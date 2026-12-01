window.__ModuleLoader__.load({
  id: 'dsh-macos-notifier',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** 本插件的 locale 命名空间 */
    const NS = 'macos-notifier';
    /** 同一会话的通知节流 */
    const THROTTLE_MS = 2000;

    /**
     * 动效档位——与交付宪章第二节的语法逐项对齐：
     * 进场 200ms / 退场 144ms（= 进场 × 0.72）/ 让位与微反馈 110ms。
     * 只动 transform 与 opacity；全部走 transition，随时可被打断。
     */
    const MOTION = { enter: 200, exit: 144, yieldMs: 110, micro: 110 };
    /** 同屏提示卡上限，超出时最旧的一张先让位 */
    const MAX_TOASTS = 3;
    /** 卡片之间的垂直间距（px），和 CSS 的 slot 计算共用 */
    const TOAST_GAP = 6;
    /** 提示层右下角边距（px） */
    const EDGE = 16;
    /** 提示层宽度（px），必须与 CSS 的 .mn-layer 一致 */
    const LAYER_WIDTH = 264;

    const zh = {
      'action.label': '通知',
      'action.on': 'macOS 通知已开启 · 点击测试',
      'action.off': 'macOS 通知未开启 · 点击开启',
      'toast.done': '这一轮已结束 · 点击回到该会话',
      'toast.back': '点击回到该会话',
      'toast.test': '通道正常 · 点击回到该会话',
      'toast.blocked': '这个环境没有系统通知 · 当前只有应用内提示 · 用 macOS 版 DSH 才有横幅',
      'toast.openSettings': '系统通知未授权 · 已打开「系统设置 › 通知」· 把 DeepSeek Harness 设为「横幅」',
      'toast.close': '关闭（不会跳转）',
      'layer.label': '会话通知',
    };

    const en = {
      'action.label': 'Notifications',
      'action.on': 'macOS notifications are on — click to test',
      'action.off': 'macOS notifications are off — click to turn on',
      'toast.done': 'Turn finished — click to return to this session',
      'toast.back': 'Click to return to this session',
      'toast.test': 'Channel works — click to return to this session',
      'toast.blocked': 'No system notifications here — in-app notice only — the macOS app is what posts banners',
      'toast.openSettings': 'Not authorized — opened System Settings › Notifications — set DeepSeek Harness to Banners',
      'toast.close': 'Dismiss (does not navigate)',
      'layer.label': 'Session notifications',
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
    // 所有动画只碰 transform 与 opacity；时长与曲线取自宪章第二节的档位。
    const CSS = `
.mn-btn{
  -webkit-app-region:no-drag;
  appearance:none;-webkit-appearance:none;background:transparent;border:0;padding:0;margin:0;
  display:inline-flex;align-items:center;justify-content:center;
  width:24px;height:24px;flex:none;
  border-radius:var(--dsw-radius-sm,6px);
  color:var(--dsw-alias-label-secondary);
  cursor:pointer;
  transition:transform 110ms cubic-bezier(0.25,0.1,0.25,1),opacity 110ms cubic-bezier(0.25,0.1,0.25,1);
}
.mn-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);transform:scale(1.06)}
.mn-btn:active{transform:scale(.94)}
.mn-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color);outline-offset:1px}
.mn-btn[data-off="true"]{opacity:.45}

.mn-layer{
  position:fixed;right:16px;bottom:16px;width:264px;height:0;
  z-index:2147483000;pointer-events:none;
  transform:translate3d(0,calc(-1 * var(--mn-lift,0px)),0);
}
.mn-toast{
  position:absolute;left:0;right:0;bottom:0;
  --mn-slot:0px;--mn-enter:0px;--mn-hover:0px;--mn-scale:1;
  --mn-dur:200ms;--mn-ease:cubic-bezier(0.23,1,0.32,1);
  box-sizing:border-box;pointer-events:auto;
  display:flex;align-items:flex-start;gap:8px;
  padding:9px 10px;
  font-family:var(--dsw-font-family);
  background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1));
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:var(--dsw-radius-md,8px);
  box-shadow:var(--dsw-elevation-prominent);
  cursor:pointer;
  opacity:1;
  transform:translate3d(0,calc(var(--mn-slot) + var(--mn-enter) + var(--mn-hover)),0) scale(var(--mn-scale));
  transition:opacity var(--mn-dur) var(--mn-ease),transform var(--mn-dur) var(--mn-ease);
}
.mn-toast:hover{--mn-hover:-1px;--mn-dur:110ms}
.mn-toast[data-enter="1"]{opacity:0;--mn-enter:6px}
.mn-toast[data-leaving="out"]{opacity:0;--mn-scale:.985;--mn-dur:144ms;--mn-ease:cubic-bezier(0.32,0,0.67,0);pointer-events:none}
.mn-toast[data-leaving="yield"]{opacity:0;--mn-scale:.985;--mn-dur:110ms;--mn-ease:cubic-bezier(0.32,0,0.67,0);pointer-events:none}
.mn-dot{
  flex:none;width:6px;height:6px;margin-top:6px;border-radius:50%;
  background:var(--dsw-alias-brand-primary);
}
.mn-toast[data-tone="warn"] .mn-dot{background:transparent;box-shadow:inset 0 0 0 1.5px var(--dsw-alias-label-secondary)}
.mn-text{min-width:0;flex:1}
.mn-title{
  font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}
.mn-desc{
  margin-top:1px;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;
}
.mn-close{
  appearance:none;-webkit-appearance:none;flex:none;
  background:transparent;border:0;padding:0;margin:-2px -3px 0 2px;
  width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;
  font:inherit;font-size:13px;line-height:22px;
  color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));
  border-radius:var(--dsw-radius-xs,4px);cursor:pointer;
  opacity:.55;
  transition:opacity 110ms cubic-bezier(0.25,0.1,0.25,1),transform 110ms cubic-bezier(0.25,0.1,0.25,1);
}
.mn-toast:hover .mn-close,.mn-toast:focus-within .mn-close{opacity:1}
.mn-close:hover{opacity:1;color:var(--dsw-alias-label-primary);transform:scale(1.12)}
.mn-close:active{transform:scale(.9)}
.mn-close:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color);outline-offset:1px;opacity:1}
@media (prefers-reduced-motion: reduce){
  .mn-toast{--mn-dur:0ms;--mn-hover:0px}
  .mn-toast:hover{--mn-hover:0px}
  .mn-toast[data-leaving="out"]{--mn-dur:0ms}
  .mn-toast[data-leaving="yield"]{--mn-dur:0ms}
  .mn-btn,.mn-close{transition-duration:0ms}
  .mn-btn:hover,.mn-btn:active,.mn-close:hover,.mn-close:active{transform:none}
}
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

    // -------------------------------------------------- 应用内提示：容器 ----
    /** 提示层容器（懒创建，挂在 body 上，不依赖任何 React 插槽） */
    let layerEl = null;
    /** 可见卡片，数组顺序＝从旧到新（最后一格贴着右下角） */
    const liveToasts = [];
    /** 排队等待进场的提示：连续多条逐张进入，不刷屏 */
    const waitingToasts = [];
    /** 单例的进场调度定时器 */
    let drainTimer = null;
    /** 上一张还在进场时，后来的要等它动完——同一时刻只让一层动 */
    let enterLockedUntil = 0;
    /** resize / focus 时合并重排 */
    let layoutFrame = 0;

    function ensureLayer() {
      if (layerEl && layerEl.isConnected) return layerEl;
      try {
        const el = document.createElement('div');
        el.className = 'mn-layer';
        el.setAttribute('data-mn-layer', '');
        el.setAttribute('role', 'region');
        el.setAttribute('aria-label', translate('layer.label'));
        document.body.appendChild(el);
        layerEl = el;
        liveToasts.length = 0;
        waitingToasts.length = 0;
        return el;
      } catch (err) {
        console.warn('[macos-notifier] layer create failed', err);
        return null;
      }
    }

    /** 卡片叠加位置：只改 transform（slot），剩余卡片跟着滑动，不做高度动画。 */
    function layoutToasts() {
      if (!layerEl) return;
      try {
        let offset = 0;
        for (let i = liveToasts.length - 1; i >= 0; i -= 1) {
          const item = liveToasts[i];
          if (!item.el) continue;
          item.el.style.setProperty('--mn-slot', `${-offset}px`);
          const height = item.el.getBoundingClientRect().height || 0;
          offset += height + TOAST_GAP;
        }
        avoidActiveInput(offset);
      } catch (err) {
        /* 布局失败不影响提示本身 */
      }
    }

    function requestLayout() {
      if (layoutFrame) return;
      layoutFrame = window.requestAnimationFrame(() => {
        layoutFrame = 0;
        layoutToasts();
      });
    }

    /**
     * 提示不许盖住正在输入的位置：算出需要抬升的高度，整层位移。
     * 抬升发生在提示进场之前，所以看得见的永远是「已经让开」的结果，不会跟手抖。
     */
    function avoidActiveInput(stackHeight) {
      if (!layerEl) return;
      let lift = 0;
      try {
        const active = document.activeElement;
        const editing =
          active &&
          active !== document.body &&
          (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT' || active.isContentEditable === true);
        if (editing && stackHeight > 0) {
          const rect = active.getBoundingClientRect();
          const bottom = window.innerHeight - EDGE;
          const top = bottom - stackHeight;
          const right = window.innerWidth - EDGE;
          const overlapsX = rect.right > right - LAYER_WIDTH && rect.left < right;
          const overlapsY = rect.bottom > top && rect.top < bottom;
          if (overlapsX && overlapsY) {
            const needed = Math.ceil(bottom - rect.top) + TOAST_GAP;
            lift = Math.min(Math.max(0, needed), Math.round(window.innerHeight * 0.5));
          }
        }
      } catch (err) {
        lift = 0;
      }
      const next = `${lift}px`;
      if (layerEl.style.getPropertyValue('--mn-lift') !== next) layerEl.style.setProperty('--mn-lift', next);
    }

    // -------------------------------------------------- 应用内提示：生命周期 ----
    function stopTimer(item) {
      if (item.timer) {
        window.clearTimeout(item.timer);
        item.timer = null;
      }
    }

    function armTimer(item, ms) {
      stopTimer(item);
      const left = typeof ms === 'number' ? ms : item.ttl;
      item.deadline = Date.now() + left;
      item.remaining = undefined;
      item.timer = window.setTimeout(() => dismissToast(item, 'out'), left);
    }

    function pauseToast(item) {
      if (!item.timer) return;
      item.remaining = Math.max(0, item.deadline - Date.now());
      stopTimer(item);
    }

    function resumeToast(item) {
      if (item.timer || item.leaving) return;
      armTimer(item, typeof item.remaining === 'number' ? item.remaining : item.ttl);
    }

    /** 「减少动态效果」：CSS 已把时长归零，这里再挡掉 JS 侧的微反馈，别让内联时长盖过它 */
    function prefersReducedMotion() {
      try {
        return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch (err) {
        return false;
      }
    }

    /** 微反馈：同会话内容被覆盖时轻轻一下，110ms 进出，不动布局 */
    function pulseToast(item) {
      const el = item.el;
      if (!el || prefersReducedMotion()) return;
      el.style.setProperty('--mn-dur', '110ms');
      el.style.setProperty('--mn-ease', 'cubic-bezier(0.25,0.1,0.25,1)');
      el.style.setProperty('--mn-scale', '1.012');
      window.setTimeout(() => {
        if (!item.el) return;
        item.el.style.setProperty('--mn-scale', '1');
        window.setTimeout(() => {
          if (!item.el) return;
          item.el.style.removeProperty('--mn-dur');
          item.el.style.removeProperty('--mn-ease');
          item.el.style.removeProperty('--mn-scale');
        }, MOTION.micro);
      }, MOTION.micro);
    }

    function resetInlineMotion(item) {
      if (!item.el) return;
      item.el.style.removeProperty('--mn-dur');
      item.el.style.removeProperty('--mn-ease');
      item.el.style.removeProperty('--mn-scale');
    }

    /**
     * 退场：先把 fade + 微缩播完再从 DOM 摘掉，绝不突然消失。
     * kind = 'yield' 是被新提示顶掉：110ms 让位，新的随后进场。
     */
    function dismissToast(item, kind) {
      if (!item.el || item.leaving) return;
      resetInlineMotion(item);
      item.leaving = kind === 'yield' ? 'yield' : 'out';
      stopTimer(item);
      item.el.setAttribute('data-leaving', item.leaving);
      const ms = item.leaving === 'yield' ? MOTION.yieldMs : MOTION.exit;
      window.setTimeout(() => removeToast(item), ms + 24);
    }

    function removeToast(item) {
      const index = liveToasts.indexOf(item);
      if (index >= 0) liveToasts.splice(index, 1);
      if (item.el && item.el.parentNode) item.el.parentNode.removeChild(item.el);
      item.el = null;
      layoutToasts();
      // 摘掉一张会让其余卡片位移，这也是一次「动」：排队的那张等它落稳再进
      enterLockedUntil = Math.max(enterLockedUntil, Date.now() + MOTION.enter);
      scheduleDrain(MOTION.enter);
    }

    function bindCardEvents(item, card, close) {
      close.addEventListener('click', (event) => {
        event.stopPropagation();
        dismissToast(item, 'out');
      });
      card.addEventListener('click', (event) => {
        if (item.leaving) return;
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('.mn-close')) return;
        // 先给回应再跳转：动画不等导航，跳过去的同时卡片自己退场
        dismissToast(item, 'out');
        jumpTo(boundCtx, item.sessionId);
      });
      // 悬停或键盘聚焦时暂停自动消失，移开继续走剩余时间
      card.addEventListener('pointerenter', () => pauseToast(item));
      card.addEventListener('pointerleave', () => resumeToast(item));
      card.addEventListener('focusin', () => pauseToast(item));
      card.addEventListener('focusout', () => resumeToast(item));
    }

    function createToast(item) {
      const layer = ensureLayer();
      if (!layer) return false;

      const card = document.createElement('div');
      card.className = 'mn-toast';
      card.setAttribute('role', 'status');
      card.setAttribute('data-tone', item.tone || 'default');
      card.setAttribute('data-enter', '1');

      const dot = document.createElement('span');
      dot.className = 'mn-dot';
      dot.setAttribute('aria-hidden', 'true');

      const text = document.createElement('div');
      text.className = 'mn-text';

      const title = document.createElement('div');
      title.className = 'mn-title';
      title.textContent = item.title;

      const desc = document.createElement('div');
      desc.className = 'mn-desc';
      desc.textContent = item.text || translate('toast.back');

      text.appendChild(title);
      text.appendChild(desc);

      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'mn-close';
      close.setAttribute('aria-label', translate('toast.close'));
      close.title = translate('toast.close');
      close.textContent = '\u00d7';

      card.appendChild(dot);
      card.appendChild(text);
      card.appendChild(close);

      item.el = card;
      item.leaving = null;

      bindCardEvents(item, card, close);
      layer.appendChild(card);
      liveToasts.push(item);
      layoutToasts();
      armTimer(item);
      enterLockedUntil = Date.now() + MOTION.enter;

      // 先按进场态画一帧，下一帧再撤标记，transition 才真会跑
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (!item.el) return;
          item.el.removeAttribute('data-enter');
        });
      });

      // 新卡片恰好落在指针下面时，别让它在用户看之前自动消失
      try {
        if (card.matches(':hover')) pauseToast(item);
      } catch (err) {
        /* 老引擎没有 :hover 匹配就当没悬停 */
      }
      return true;
    }

    function scheduleDrain(delay) {
      if (drainTimer) return;
      drainTimer = window.setTimeout(() => {
        drainTimer = null;
        drain();
      }, Math.max(0, delay || 0));
    }

    /** 排队出队：一次只让一张进场；满了先让最旧的一张 110ms 让位。 */
    function drain() {
      if (!waitingToasts.length) return;
      const now = Date.now();
      if (now < enterLockedUntil) {
        scheduleDrain(enterLockedUntil - now);
        return;
      }
      const live = liveToasts.filter((row) => !row.leaving);
      if (live.length >= MAX_TOASTS) {
        const oldest = live[0];
        // MAX_TOASTS < 1 是病态配置：不弹也不崩
        if (!oldest) return;
        dismissToast(oldest, 'yield');
        scheduleDrain(MOTION.yieldMs);
        return;
      }
      const item = waitingToasts.shift();
      if (createToast(item)) scheduleDrain(MOTION.enter);
      else scheduleDrain(MOTION.micro);
    }

    // -------------------------------------------------- 应用内提示总线 ----
    function publishToast(payload) {
      const item = {
        title: payload.title || 'DSH',
        text: payload.text || '',
        sessionId: payload.sessionId || null,
        ttl: payload.ttl || 9000,
        tone: payload.tone || 'default',
        timer: null,
        deadline: 0,
        remaining: undefined,
        leaving: null,
        el: null,
      };

      // 同一会话只留一张：和系统通知的 tag 替换语义一致，同一件事处处一样
      const existing = item.sessionId
        ? liveToasts.find((row) => row.sessionId === item.sessionId && !row.leaving)
        : null;
      if (existing) {
        const titleEl = existing.el && existing.el.querySelector('.mn-title');
        const descEl = existing.el && existing.el.querySelector('.mn-desc');
        if (titleEl) titleEl.textContent = item.title;
        if (descEl) descEl.textContent = item.text || translate('toast.back');
        if (existing.el) existing.el.setAttribute('data-tone', item.tone);
        existing.text = item.text;
        // 前后台切换后按新的存活时长重算，别沿用第一张的 9 秒
        existing.ttl = item.ttl;
        armTimer(existing, existing.ttl);
        pulseToast(existing);
        return;
      }

      waitingToasts.push(item);
      scheduleDrain(0);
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

    // --------------------------------------------------------- 会话目录 ----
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

    // -------------------------------------------------------- 系统通知 ----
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

    /** 一个事件同时喂给两条通道：系统通知 + 应用内提示。 */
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

        // 权限可能是在系统设置里改的：窗口重新获得焦点时重读一次，
        // 免得铃铛一直停在启动那一刻的旧状态（系统能判断的，不留给用户记）
        React.useEffect(() => {
          const sync = () => setState(permission());
          window.addEventListener('focus', sync);
          document.addEventListener('visibilitychange', sync);
          return () => {
            window.removeEventListener('focus', sync);
            document.removeEventListener('visibilitychange', sync);
          };
        }, []);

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
              publishToast({ title, text: t('toast.blocked'), sessionId, tone: 'warn' });
              return;
            }
            // denied / default（系统层面没开）：直接把人送到通知设置
            openNotificationSettings();
            publishToast({ title, text: t('toast.openSettings'), sessionId, tone: 'warn' });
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
        layerEl = null;
        liveToasts.length = 0;
        waitingToasts.length = 0;

        ctx.effect(() => startWatch(ctx, t), 'macos-notifier: session status watch');

        // 点横幅若只把窗口拉到前台、没触发 onclick，这里补跳一次
        const onFocus = () => {
          const pending = takePending();
          if (pending) jumpTo(ctx, pending);
        };
        window.addEventListener('focus', onFocus);
        ctx.effect(() => () => window.removeEventListener('focus', onFocus), 'macos-notifier: focus fallback');

        // 窗口尺寸与焦点变化都会改变「提示会不会盖住输入框」，合并到一帧里重排
        window.addEventListener('resize', requestLayout);
        document.addEventListener('focusin', requestLayout);
        document.addEventListener('focusout', requestLayout);
        ctx.effect(
          () => () => {
            window.removeEventListener('resize', requestLayout);
            document.removeEventListener('focusin', requestLayout);
            document.removeEventListener('focusout', requestLayout);
          },
          'macos-notifier: toast layout listeners'
        );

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
