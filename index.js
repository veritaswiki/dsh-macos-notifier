export const name = 'dsh-macos-notifier';

/**
 * macOS 原生通知（客户端驱动版）
 *
 * 这个插件的能力全部在 client.js 里：DSH 的渲染层就是 DeepSeek Harness.app 本体，
 * 在那里 `new Notification()` 弹出来的系统通知，应用身份就是 DSH 自己；
 * 点击回调直接在同一个渲染层里调用 `uiWorkspace.openSession(sessionId)` 跳回会话。
 *
 * 宿主侧因此不需要做任何事——不 spawn osascript、不写状态文件、不跨进程通信。
 * 保留这个 no-op 插件是为了让 bundle 在 profile 里有一行可启停的 Loader entry，
 * client 模块扫描依赖这一行存在。
 */
export function apply() {}

export default { name, apply };
