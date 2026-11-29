# Changelog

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
