window.__ModuleLoader__.load({
  id: 'dsh-macos-notifier',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** 本插件的 locale 命名空间 */
    const NS = 'macos-notifier';
    /** 同一会话的通知节流 */
    const THROTTLE_MS = 2000;

    const zh = {
      'action.label': '通知',
      'action.on': 'macOS 通知已开启 · 点击测试',
      'action.off': 'macOS 通知未开启 · 点击申请',
      'toast.done': '这一轮已经结束。',
      'toast.back': '点击回到该会话',
      'toast.test': '通知通道工作正常，点击回到该会话。',
      'toast.blocked': '系统通知未授权，仅显示应用内提示。',
      'toast.openSettings': '已打开系统通知设置，请把 DeepSeek Harness 设为「横幅」。',
      'toast.close': '关闭',
    };

    const en = {
      'action.label': 'Notifications',
      'action.on': 'macOS notifications are on — click to test',
      'action.off': 'macOS notifications are off — click to allow',
      'toast.done': 'This turn has finished.',
      'toast.back': 'Click to return to this session',
      'toast.test': 'Channel works. Click to return to this session.',
      'toast.blocked': 'System notifications are not allowed; showing the in-app notice only.',
      'toast.openSettings': 'Opened Notifications settings — set DeepSeek Harness to Banners.',
      'toast.close': 'Dismiss',
    };

    // 铃铛：内联 SVG，用 currentColor 描边，和宿主其它图标同一视觉重量
    function BellIcon() {
      return h(
        'svg',
        {
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': 'true',
          focusable: 'false',
          style: { display: 'block' },
        },
        h('path', {
          d: 'M8 2.4c-2.05 0-3.5 1.55-3.5 3.7v2.55L3.4 10.5h9.2l-1.1-1.85V6.1c0-2.15-1.45-3.7-3.5-3.7Z',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M6.75 12.1a1.35 1.35 0 0 0 2.5 0',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinecap: 'round',
        })
      );
    }

    // 只跟随宿主主题 token：字号阶梯、分割线、圆角、阴影都对齐 DSH 自己的控件与设置页。
    const CSS = `
.mn-btn{
  -webkit-app-region:no-drag;
  appearance:none;-webkit-appearance:none;background:transparent;border:0;padding:0;margin:0;
  display:inline-flex;align-items:center;justify-content:center;
  width:24px;height:24px;flex:none;
  border-radius:var(--dsw-radius-sm,6px);
  color:var(--dsw-alias-label-secondary);
  cursor:pointer;
  transition:background-color .12s ease,color .12s ease;
}
.mn-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}
.mn-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color);outline-offset:1px}
.mn-btn[data-off="true"]{opacity:.45}

.mn-host{
  position:fixed;right:16px;bottom:16px;z-index:2147483000;
  display:flex;flex-direction:column;gap:6px;pointer-events:none;
}
.mn-toast{
  pointer-events:auto;box-sizing:border-box;
  width:252px;
  display:flex;align-items:flex-start;gap:8px;
  padding:9px 10px;
  font-family:var(--dsw-font-family);
  background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1));
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-md,8px);
  box-shadow:var(--dsw-elevation-prominent);
  cursor:pointer;
  transition:background-color .12s ease;
}
.mn-toast:hover{background:var(--dsw-alias-bg-layer-1)}
.mn-dot{
  flex:none;width:6px;height:6px;margin-top:5px;border-radius:50%;
  background:var(--dsw-alias-brand-primary);
}
.mn-text{min-width:0;flex:1}
.mn-title{
  font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}
.mn-desc{margin-top:1px;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.mn-close{
  appearance:none;-webkit-appearance:none;flex:none;
  background:transparent;border:0;padding:0;margin:0;
  width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;
  font:inherit;font-size:12px;line-height:16px;
  color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));
  border-radius:var(--dsw-radius-xs,4px);cursor:pointer;
}
.mn-close:hover{color:var(--dsw-alias-label-primary)}
.mn-close:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color);outline-offset:1px}
`;

    /** 常驻 shell.overlay 的样式宿主：只渲染 <style>，插件卸载即随组件一起清除。 */
    function makeStyleHost() {
      return function StyleHost() {
        return h('style', null, CSS);
      };
    }

    // ---------------------------------------------------------------- 状态 ----
    const running = new Map();
    const lastNotified = new Map();
    let toastSeq = 0;
    /** 模块级翻译，供命令式渲染使用（apply 时绑定） */
    let translate = (key) => key;
    /** 模块级 ctx，供命令式渲染使用（apply 时绑定） */
    let boundCtx = null;
    /** 系统通知的待跳转目标：横幅被点击或窗口重新获得焦点时任一路径都能补跳 */
    const PENDING_KEY = 'dsh.macos-notifier.pending';
    const PENDING_TTL_MS = 90000;

    function setPending(sessionId) {
      try {
        localStorage.setItem(PENDING_KEY, JSON.stringify({ sessionId, at: Date.now() }));
      } catch (err) {
        /* localStorage 不可用时只靠 onclick */
      }
    }

    function takePending() {
      try {
        const raw = localStorage.getItem(PENDING_KEY);
        if (!raw) return null;
        localStorage.removeItem(PENDING_KEY);
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.sessionId) return null;
        if (Date.now() - Number(parsed.at || 0) > PENDING_TTL_MS) return null;
        return parsed.sessionId;
      } catch (err) {
        return null;
      }
    }
    /** 提示层容器（懒创建，挂在 body 上，不依赖任何 React 插槽） */
    let layerEl = null;

    function ensureLayer() {
      if (layerEl && layerEl.isConnected) return layerEl;
      try {
        const el = document.createElement('div');
        el.setAttribute('data-mn-layer', '');
        el.style.cssText =
          'position:fixed;right:16px;bottom:16px;z-index:2147483000;' +
          'display:flex;flex-direction:column;gap:6px;pointer-events:none;';
        document.body.appendChild(el);
        layerEl = el;
        return el;
      } catch (err) {
        console.warn('[macos-notifier] layer create failed', err);
        return null;
      }
    }

    function permission() {
      try {
        return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
      } catch (err) {
        return 'unsupported';
      }
    }

    function askPermission() {
      if (typeof Notification === 'undefined') return Promise.resolve('unsupported');
      if (Notification.permission !== 'default') return Promise.resolve(Notification.permission);
      try {
        return Notification.requestPermission();
      } catch (err) {
        return Promise.resolve('denied');
      }
    }

    // ---------------------------------------------------------- 会话目录 ----
    function readSessions(ctx) {
      try {
        const svc = ctx.get('sessions');
        const list = svc && svc.list;
        if (!list) return null;
        if (typeof list.getSnapshot === 'function') return list.getSnapshot();
        if (typeof list.get === 'function') return list.get();
        if (typeof list === 'object' && 'byId' in list) return list;
      } catch (err) {
        /* 快照暂不可读 */
      }
      return null;
    }

    function titleOf(ctx, sessionId) {
      try {
        const snap = readSessions(ctx);
        const row = snap && snap.byId && snap.byId[sessionId];
        const title = row && (row.title || row.displayTitle || row.label);
        return typeof title === 'string' && title.trim() ? title.trim() : null;
      } catch (err) {
        return null;
      }
    }

    function isNotifiable(ctx, sessionId) {
      try {
        const snap = readSessions(ctx);
        const row = snap && snap.byId && snap.byId[sessionId];
        if (!row) return true;
        if (row.origin === 'subagent' || row.parentId || row.parentSessionId) return false;
        if (row.blank === true) return false;
        return true;
      } catch (err) {
        return true;
      }
    }

    // ------------------------------------------------------------ 跳转 ----
    function jumpTo(ctx, sessionId) {
      try {
        window.focus();
      } catch (err) {
        /* ignore */
      }
      if (!sessionId) return false;
      const workspace = ctx.get('uiWorkspace');
      if (!workspace || typeof workspace.openSession !== 'function') return false;
      try {
        workspace.openSession(sessionId);
        return true;
      } catch (err) {
        console.warn('[macos-notifier] jump failed', err);
        return false;
      }
    }

    /** 打开 macOS 通知设置，让用户把 DSH 的横幅打开。 */
    function openNotificationSettings() {
      const url = 'x-apple.systempreferences:com.apple.Notifications-Settings.extension';
      try {
        window.open(url, '_self');
        return true;
      } catch (err) {
        return false;
      }
    }

    // -------------------------------------------------- 应用内提示总线 ----
    function publishToast(payload) {
      const toast = {
        id: ++toastSeq,
        title: payload.title || 'DSH',
        text: payload.text || '',
        sessionId: payload.sessionId || null,
        ttl: payload.ttl || 9000,
      };
      renderToast(toast);
    }

    /** 命令式渲染一张提示卡：不经过 React、不经过插槽，任何实例都能弹。 */
    function renderToast(toast) {
      const layer = ensureLayer();
      if (!layer) return;
      try {
        const card = document.createElement('div');
        card.className = 'mn-toast';
        card.setAttribute('role', 'status');

        const dot = document.createElement('span');
        dot.className = 'mn-dot';

        const text = document.createElement('div');
        text.className = 'mn-text';

        const title = document.createElement('div');
        title.className = 'mn-title';
        title.textContent = toast.title;

        const desc = document.createElement('div');
        desc.className = 'mn-desc';
        desc.textContent = toast.text || translate('toast.back');

        text.appendChild(title);
        text.appendChild(desc);

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'mn-close';
        close.setAttribute('aria-label', translate('toast.close'));
        close.textContent = '\u00d7';
        close.addEventListener('click', (event) => {
          event.stopPropagation();
          card.remove();
        });

        card.appendChild(dot);
        card.appendChild(text);
        card.appendChild(close);
        card.style.pointerEvents = 'auto';
        card.addEventListener('click', () => {
          jumpTo(boundCtx, toast.sessionId);
          card.remove();
        });

        layer.appendChild(card);
        // 最多同时三张，旧的先退场
        while (layer.children.length > 3) layer.removeChild(layer.firstChild);
        setTimeout(() => card.remove(), toast.ttl);
      } catch (err) {
        console.warn('[macos-notifier] toast render failed', err);
      }
    }

    // 应用在前台时 macOS 会把自身通知压成 as none，
    // 这一路负责保证「你正看着 DSH」时也一定能看到。
    function windowFocused() {
      try {
        if (document.visibilityState === 'hidden') return false;
        if (typeof document.hasFocus === 'function') return document.hasFocus();
        return true;
      } catch (err) {
        return true;
      }
    }

    // -------------------------------------------------------- 系统通知 ----
    function systemNotify(ctx, { title, body, sessionId }) {
      if (typeof Notification === 'undefined') return false;
      if (Notification.permission !== 'granted') return false;

      const key = sessionId || title;
      const now = Date.now();
      if (now - (lastNotified.get(key) || 0) < THROTTLE_MS) return false;
      lastNotified.set(key, now);

      try {
        const n = new Notification(title, {
          body,
          tag: sessionId ? `dsh-session-${sessionId}` : undefined,
          silent: false,
        });
        setPending(sessionId);
        n.onclick = () => {
          takePending();
          jumpTo(ctx, sessionId);
          try {
            n.close();
          } catch (err) {
            /* ignore */
          }
        };
        return true;
      } catch (err) {
        console.warn('[macos-notifier] system notify failed', err);
        return false;
      }
    }

    /** 一个事件同时喂给两条通道：系统通知 + 前台时的应用内提示。 */
    function announce(ctx, { title, sessionId, text }) {
      systemNotify(ctx, { title, body: text, sessionId });
      // macOS 目前把 DSH 的横幅静音（usernoted 记录 as none），
      // 所以应用内提示是唯一可靠通道：不在前台时留久一点，回来还能看见。
      const focused = windowFocused();
      publishToast({ title, text, sessionId, ttl: focused ? 9000 : 60000 });
    }

    // ------------------------------------------------------------ 边沿 ----
    function onStatus(ctx, sessionId, isRunning, t) {
      if (!sessionId) return;
      const prev = running.get(sessionId);
      running.set(sessionId, isRunning);
      if (prev !== true || isRunning !== false) return;
      if (!isNotifiable(ctx, sessionId)) return;
      announce(ctx, {
        title: titleOf(ctx, sessionId) || 'DSH',
        sessionId,
        text: t('toast.done'),
      });
    }

    function seed(ctx) {
      const snap = readSessions(ctx);
      if (!snap || !snap.byId) return;
      for (const id of Object.keys(snap.byId)) {
        const row = snap.byId[id];
        if (row && typeof row.running === 'boolean') running.set(id, row.running);
      }
    }

    function startWatch(ctx, t) {
      seed(ctx);
      const remote = ctx.get('remote');
      if (remote && typeof remote.$on === 'function') {
        try {
          const off = remote.$on('api-session/status', (sessionId, isRunning) => {
            onStatus(ctx, sessionId, Boolean(isRunning), t);
          });
          if (typeof off === 'function') return off;
        } catch (err) {
          console.warn('[macos-notifier] remote status unavailable, fallback to poll', err);
        }
      }
      const timer = setInterval(() => {
        const snap = readSessions(ctx);
        if (!snap || !snap.byId) return;
        for (const id of Object.keys(snap.byId)) {
          const row = snap.byId[id];
          if (!row || typeof row.running !== 'boolean') continue;
          const prev = running.get(id);
          if (prev === undefined) {
            running.set(id, row.running);
            continue;
          }
          if (prev !== row.running) onStatus(ctx, id, row.running, t);
        }
      }, 800);
      return () => clearInterval(timer);
    }

    // ------------------------------------------------------ 头部小铃铛 ----
    function makeAction(ctx, t) {
      return function NotifierAction(props) {
        const [state, setState] = React.useState(permission());

        const sessionId =
          (props && props.session && (props.session.sessionId || props.session.id)) ||
          (props && props.sessionId) ||
          null;
        const granted = state === 'granted';

        const fire = () => {
          // 只有在用户手势里请求权限，macOS 才认（spec 第 3 步）
          askPermission().then((next) => {
            setState(next);
            const title = titleOf(ctx, sessionId) || 'DSH';
            if (next === 'granted') {
              systemNotify(ctx, { title, body: t('toast.test'), sessionId });
              publishToast({ title, text: t('toast.test'), sessionId });
              return;
            }
            if (next === 'unsupported') {
              publishToast({ title, text: t('toast.blocked'), sessionId });
              return;
            }
            // denied / default（系统层面没开）：直接把人送到通知设置
            openNotificationSettings();
            publishToast({ title, text: t('toast.openSettings'), sessionId });
          });
        };

        return h(
          'button',
          {
            type: 'button',
            className: 'mn-btn',
            'data-off': granted ? 'false' : 'true',
            title: granted ? t('action.on') : t('action.off'),
            'aria-label': granted ? t('action.on') : t('action.off'),
            onClick: fire,
          },
          h(BellIcon, null)
        );
      };
    }

    // ------------------------------------------------------------ 注册 ----
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale');
        if (locale && typeof locale.register === 'function') {
          ctx.effect(() => locale.register(NS, { zh, en }), 'macos-notifier: dictionaries');
        }
        const t =
          locale && typeof locale.bind === 'function'
            ? locale.bind(NS)
            : (key) => (zh[key] !== undefined ? zh[key] : key);

        translate = t;
        boundCtx = ctx;

        // 模块热替换不整页刷新，会留下上一代的提示图层；启动时先清干净
        try {
          for (const stale of document.querySelectorAll('[data-mn-layer]')) stale.remove();
        } catch (err) {
          /* ignore */
        }
        ctx.effect(() => startWatch(ctx, t), 'macos-notifier: session status watch');

        // 点横幅若只把窗口拉到前台、没触发 onclick，这里补跳一次
        const onFocus = () => {
          const pending = takePending();
          if (pending) jumpTo(ctx, pending);
        };
        window.addEventListener('focus', onFocus);
        ctx.effect(() => () => window.removeEventListener('focus', onFocus), 'macos-notifier: focus fallback');

        const slots = ctx.get('slots');
        if (!slots || typeof slots.inject !== 'function') return;

        slots.inject('shell.overlay', () =>
          slots.register(
            { name: 'shell.overlay', id: 'macos-notifier-style', order: 200, label: () => t('action.label') },
            makeStyleHost()
          )
        );

        slots.inject('conversation.session.header.utilities', () =>
          slots.register(
            {
              name: 'conversation.session.header.utilities',
              id: 'macos-notifier-action',
              order: 90,
              label: () => t('action.label'),
            },
            makeAction(ctx, t)
          )
        );


      },
    };
  },
});
