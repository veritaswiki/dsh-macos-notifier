# Changelog

## [0.1.2] - 2026-12-01

中文条目。行为语义未改：9 秒 / 60 秒、2 秒节流、`tag` 替换、子代理与空白会话过滤、90 秒补跳窗口、同屏最多 3 张，全部与 0.1.1 一致。

### Verified

- `node --check index.js` 与 `node --check client.js` 通过；`node scripts/sanitize-check.mjs` 输出 `clean (0 hits)`。
- 逻辑级烟测（假 DOM + 虚拟时钟驱动**真实** `client.js`，脚本不入库）29 项全绿，覆盖：进场与标题取值、系统通知 `tag`、同会话合并、3 张上限时最旧一张以 `yield` 让位、悬停暂停后按剩余时间退场、点击跳转、关闭不触发跳转、子代理与空白会话不通知、未授权时只出应用内提示、后台 60 秒不外溢、reduced-motion 下不写内联时长、全流程无内部警告。
- 该烟测在过程中抓到并修掉一个死锁：`drain()` 在提示容器还没懒创建时提前返回，第一条提示永远不会出现。
- 宿主契约调用点逐行沿用 0.1.1：`api-session/status`、`sessions.list.getSnapshot().byId`、`uiWorkspace.openSession`、`slots.inject/register`、`locale.register/bind`。
- 未做的验证：真机视觉验收（动效顺滑度、深浅色、窄窗）与冷装烟测按交付宪章第七节由主控执行。

### Changed

- 文案：副标题统一为「这一轮已结束 · 点击回到该会话」；未授权与不支持环境改成三段式（发生了什么 → 当前状态 → 下一步）；关闭按钮的 `title` 与 `aria-label` 写明「不会跳转」。
- 动效：进场 200 ms `cubic-bezier(0.23,1,0.32,1)`、退场 144 ms `cubic-bezier(0.32,0,0.67,0)`、让位与微反馈 110 ms；只动 `transform` 与 `opacity`，删掉原来的 `background-color .12s`、`color .12s` 颜色过渡。
- 堆叠：由 `flex + gap` 改为绝对定位 + `--mn-slot` 位移，卡片的进出与让位只改 `transform`，其余卡片跟着平滑滑动。
- 同会话的重复结束改为原地替换文案并重置计时（对齐系统通知的 `tag` 语义），附 110 ms 微反馈；连续不同会话则排队，一次只进一张。
- 提示层宽度 252 px → 264 px，副标题最多 3 行，关掉原来单行溢出。
- 铃铛状态在窗口重新获得焦点、页面可见性变化时重读权限，不再停在启动那一刻的旧值。
- 文档：README / README.en.md 按交付宪章第四节 12 段重写并一一对应，新增 `ROADMAP.md`，补 npm 徽章；`package.json` 的 `files` 收录 `ROADMAP.md`。

### Fixed

- 第一条应用内提示永远不出现（`drain()` 在容器懒创建之前就返回了）。
- 超过 3 条时旧卡片被 `removeChild` 直接抹掉，没有退场过程。
- 提示层可能盖住正在输入的输入框：按 `document.activeElement` 的矩形整体抬升，且在提示进场之前算好，看不见它移动。
- `prefers-reduced-motion` 全仓 0 处命中：CSS 把 `--mn-dur` 归零，JS 侧再跳过内联微反馈，状态仍可辨识。
- 关闭按钮 16 px 热区偏小且紧贴卡片点击区，容易误触跳转 → 22×22、独立 `stopPropagation`、悬停时才加深。
- 新卡片正好落在指针下方时会被立刻计时 → 检测到 `:hover` 即暂停。

## [0.1.1] - 2026-11-29

### Changed

- Corrected both READMEs to state that every eligible session-completion event always publishes an in-app card, regardless of system notification permission: 9 seconds while focused, 60 seconds while unfocused. The card also appears alongside an allowed system banner; notification timing and publication logic are unchanged.
- Documented macOS permission setup: System Settings → Notifications → DeepSeek Harness → Banners, with Allow Notifications enabled. The system banner title is the session name; clicking it returns to that session.
- Declared engines: Node `>=20`, DSH `>=0.2.2-rc.1 <0.3.0`.
- Adapted session snapshot reads to the installed `0.2.2-rc.5` contract: title fallback now includes `displayTitle`, and parent-session filtering includes `parentId`. Legacy `label` and `parentSessionId` fallbacks remain supported. No other client API adaptation was needed.
- Clarified that polling starts only when remote event subscription is unavailable or throws; an event-name change alone does not activate it.

### Compatibility evidence

Static inspection of the installed DSH `0.2.2-rc.5` host on 2026-11-29. Paths below are relative to `/opt/homebrew/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/`.

| API / contract | Evidence path | Observed contract |
| --- | --- | --- |
| Module registration | `dsh-client-modules/src/client/manifest.ts` | `ClientBundleRegistration.factory(require)` and `ClientModuleLoaderTarget.load(registration)` remain available. |
| Session navigation | `dsh-client-ui-workspace/src/client/navigation.ts` | The `uiWorkspace` service still exposes `openSession(target: SessionTarget): void`; `dsh-api-session-controller/src/client/contract/sessions.ts` defines `SessionTarget` to include a session ID. |
| Session snapshots | `dsh-api-session-controller/src/client/contract/sessions.ts`; `dsh-api-session-controller/src/client/sessions/service.ts` | `sessions.list` is an observable snapshot with `getSnapshot()` and `byId`. Rows contain `title`, `displayTitle`, `running`, `origin`, `parentId`, and `blank`; `label` and `parentSessionId` are not current row fields. Also checked `dsh-api-session-controller/lib/types/client/sessions/service.d.ts`. |
| Status subscription | `dsh-api-gateway/src/client/index.ts`; `dsh-api-session-controller/src/client/index.ts`; `dsh-api-session-controller/src/types.ts` | `remote.$on(event, listener)` returns a disposer; `api-session/status(sessionId, running)` remains declared and used by the host client. |
| Slot registration | `dsh-client-ui-renderer/src/client/registry.ts` | The `slots` service retains `inject(key, callback)` and `register(options, component)`, with disposal through Cordis effects. |
| Translation | `dsh-client-locale/src/client/index.ts` | The `locale` service retains `register(namespace, { zh, en })` returning a disposer and `bind(namespace)` returning a translation function. |
| Style overlay | `dsh-client-ui-layout/src/client/index.ts`; `dsh-client-ui-layout/src/client/AppFrame.tsx` | `shell.overlay` remains a root-scoped list slot and is rendered by the app frame. |
| Bell action | `dsh-client-ui-conversation/src/client/contract/slots.ts`; `dsh-client-ui-conversation/src/client/apply.ts` | `conversation.session.header.utilities` remains a session-scoped list slot. Session scope supplies `sessionId` via `dsh-client-ui-session/src/client/index.ts`. |
| Bundle configuration | `dsh-client-ui-plugin-manager/src/client/slot-contract.ts`; `dsh-client-ui-plugin-manager/src/client/index.ts` | `plugins.bundle.config` still exists as a root-scoped keyed slot, keyed by package name. This plugin does not use it and has no settings page. |

This records source and declaration compatibility, not a live macOS banner, click-navigation, or full version-range test.

## [0.1.0] - 2026-11-11

First public release.

> Version note: earlier iterations used internal sequence numbers (the sections below). The public series restarts here at 0.1.0; internal numbers are not carried over.


本项目遵循 [Keep a Changelog](https://keepachangelog.com/) 与 [语义化版本](https://semver.org/)。

## [Unreleased]

无。

## [3.0.0] - 2026-11-10

首个公开版本。全部通知逻辑在 `client.js`（DSH 渲染层），`index.js` 是空的 no-op 插件。

### Added

- 会话「运行中 → 已停止」边沿触发 macOS 系统通知：订阅 `remote.$on('api-session/status')`，
  `onStatus()` 只在 `prev === true && isRunning === false` 时继续。
- 通知标题取会话名（`sessions` 快照 `byId[id].title`，回退 `label`，再回退 `DSH`）。
- 点击通知回到该会话：`uiWorkspace.openSession(sessionId)`。
- 点击兜底：发通知时把目标 `sessionId` 写进 `localStorage`（键 `dsh.macos-notifier.pending`，
  `PENDING_TTL_MS = 90000`），`window` 的 `focus` 事件里补跳一次。
- `tag` 固定为 `dsh-session-<sessionId>`，同一会话的通知互相替换；`THROTTLE_MS = 2000` 节流。
- 应用内提示通道：命令式 DOM 在 `document.body` 上挂 `[data-mn-layer]` 容器，同屏最多 3 张，
  前台 9000 ms / 后台 60000 ms 自动消失。
- 会话头部工具区的小铃铛测试按钮：`conversation.session.header.utilities` 插槽，
  `id: 'macos-notifier-action'`，`order: 90`。
- `shell.overlay` 插槽只注册一段 `<style>`，`id: 'macos-notifier-style'`，`order: 200`，
  随插件卸载移除。
- 会话过滤：`origin === 'subagent'`、带 `parentSessionId`、`blank === true` 的会话不发通知。
- `remote.$on` 不可用时退化为每 800 ms 轮询 `sessions` 快照。
- `locale/zh.json`、`locale/en.json` 提供插件名与描述。

### Changed

- 公开包名统一为 `dsh-macos-notifier`：`package.json` 的 `name`、`index.js` 的 `name` 导出、
  `client.js` 的模块 id、`cordis.patch.yml` 的 `insert.name` 四项逐字一致。
- 补齐开源元数据：`license`、`author`、`keywords`、`repository`、`homepage`、`bugs`、
  `publishConfig`、`engines`。
- 依赖全部由宿主提供：`client.js` 只 `require('react')`，`index.js` 无 import，
  仓库不再带 `node_modules`。

### Notes

- 不调用 osascript、不起子进程、不写状态文件；通知的应用身份就是 DSH 本体。
- 系统通知权限未授予时不会有横幅，此时只有应用内提示。
