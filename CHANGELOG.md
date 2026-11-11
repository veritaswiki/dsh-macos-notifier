# Changelog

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
