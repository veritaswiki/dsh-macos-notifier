# dsh-macos-notifier — 会话结束时的一条通知

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![DSH](https://img.shields.io/badge/dsh-%3E%3D0.2.2--rc.1%20%3C0.3.0-lightgrey)
![npm](https://img.shields.io/npm/v/dsh-macos-notifier)

> 会话跑完这一轮时发一条 macOS 通知（标题是会话名，点击回到那个会话），同时**必定**在窗口右下角显示一张应用内提示：窗口在前台 9 秒、在后台 60 秒。通知由 DSH 自己的渲染层发出——不起子进程、不调用 `osascript`、不写状态文件。

## 这是什么

- 一个**维护级**的 DSH 插件：只做「会话结束 → 通知我」这一件事，不加新能力。
- 两条通道一起发：系统通知（需要授权）和**始终显示**的应用内提示卡，后者保证 macOS 把横幅压成静默时你也不会漏掉。
- 会话头部有一个小铃铛，用来确认通知通道通不通。

**它不做什么**（挡误用，三句话里的第三句）：

- 不做**告警中心**：不区分严重程度、不分类型、不做聚合策略，只有「这一轮结束了」一种事件。
- 不做**历史列表**：不保存过往通知，关掉即消失；要回溯请用会话列表本身。
- 不**替代系统通知中心**：横幅的展示、静音、专注模式、通知分组全部由 macOS 决定，插件只负责投递一次。

## 30 秒上手

**方式 A：让 Agent 用 `plugin_manager` 安装**（推荐）

对 DSH 里的 Agent 说「装 `dsh-macos-notifier`」，它会执行：

```
plugin_manager({ action: "install_bundle", target: "github:veritaswiki/dsh-macos-notifier" })
plugin_manager({ action: "set_bundle", target: "dsh-macos-notifier", enabled: true })
```

已 clone 到本地就把 `target` 换成 `file:/abs/path/to/dsh-macos-notifier`。

**方式 B：手动挂到 profile**

1. 把仓库放到任意目录，记作 `/abs/path/to/dsh-macos-notifier`。
2. 编辑 `~/.dsh/profiles/<profile>/package.json`：`dependencies` 里加 `"dsh-macos-notifier": "link:/abs/path/to/dsh-macos-notifier"`，`dsh.profile.bundles` 数组里加 `"dsh-macos-notifier"`。
3. 在 profile 目录安装依赖（DSH 下次启动也会自己装），重启 DSH。

**方式 C：npm**

`plugin_manager({ action: "install_bundle", target: "dsh-macos-notifier" })`，或手动在 profile 的 `dependencies` 写 `"dsh-macos-notifier": "0.1.2"`。

装完想看到横幅，需要在**系统设置 → 通知 → DeepSeek Harness** 里允许通知并选「横幅」；也可以用头部小铃铛一键申请——macOS 只认用户手势里的权限请求。

## 它如何工作

**宿主接口层。** 插件在客户端订阅宿主的 `remote.$on('api-session/status', (sessionId, running) => …)`，只认「`true` → `false`」这一条边沿：运行中途的状态抖动、重复事件都不触发。订阅拿不到时退化为每 800 ms 读一次 `sessions.list` 快照并比对 `running` 字段。`index.js` 是空的 no-op 插件，只负责在 profile 里留一行可启停的 Loader entry，不做任何宿主侧动作。

**数据层。** 标题取会话快照 `byId[sessionId]` 的 `title`，缺失时依次回退 `displayTitle`、旧字段 `label`，最后回退 `DSH`。副标题是固定一句「这一轮已结束 · 点击回到该会话」，**不是**最后一条回复的摘要。过滤掉 `origin === 'subagent'`、带父会话（`parentId` / 旧字段 `parentSessionId`）、以及 `blank === true` 的会话——Agent Teams 的成员以子代理会话运行，因此同样被这一条覆盖（宿主用 `origin: 'subagent'` 标记它们，插件没有单独的 Teams 分支）。

**UI 层。** 系统通知走渲染层的 `new Notification(title, { body, tag: 'dsh-session-<id>' })`，`tag` 让同一会话的横幅互相替换而不是堆一列，点击回调直接调用宿主 `uiWorkspace.openSession(sessionId)` 跳回会话。应用内提示是命令式的 DOM 卡片，挂在 `body` 上一个 `[data-mn-layer]` 容器里，不经过 React 插槽，所以任何页面都能弹；样式通过 `shell.overlay` 插槽注入一段 `<style>`，随插件卸载一起清除。

## 配置

**没有设置页**，没有 Config schema：`index.js` 的 `apply()` 是空函数，UI 里没有任何可改的开关。可调的只有代码常量与系统权限：

| 键 | 位置 | 类型 | 默认 | 改了会怎样 |
| --- | --- | --- | --- | --- |
| 前台存活时间 | `client.js` `announce()` | number(ms) | `9000` | 窗口可见且有焦点时，提示卡停留多久；悬停或键盘聚焦时暂停计时 |
| 后台存活时间 | `client.js` `announce()` | number(ms) | `60000` | 窗口隐藏或失焦时停留多久，为的是你切回来还能看见 |
| `THROTTLE_MS` | `client.js` | number(ms) | `2000` | 同一会话两条**系统通知**的最小间隔；窗口内的第二次不发横幅（应用内提示不受限） |
| `MAX_TOASTS` | `client.js` | number | `3` | 同屏提示卡上限；再多就先让最旧的一张退场，排队进来 |
| `MOTION` | `client.js` | object | 进场 `200` / 退场 `144` / 让位 `110` / 微反馈 `110` | 动效档位，见下节；改大只会更慢，不会更顺 |
| `PENDING_TTL_MS` | `client.js` | number(ms) | `90000` | 待跳转目标在 `localStorage` 里的有效期，超时不再补跳 |
| `PENDING_KEY` | `client.js` | string | `dsh.macos-notifier.pending` | 待跳转目标的存储键；改它等于丢掉旧版本留下的待跳转 |
| `dsh.client.immediately` | `package.json` | boolean | `true` | client 模块随宿主立即加载；改 `false` 会晚一步开始监听，可能漏掉第一次结束 |
| 系统通知权限 | 系统设置 → 通知 → DeepSeek Harness | 枚举 | 未授权 | 未授权时不发横幅，应用内提示照旧；插件不会替你打开权限 |

**非法值行为**：所有时间都是「毫秒数，`|| 默认值` 兜底」——`0`、`NaN`、非数字会被替换成默认值，不会出现永不过期的提示；负数会立刻退场。`MAX_TOASTS` 小于 1 时提示一律不进场（不崩，但等于关掉提示卡）。

## 指令与界面

本插件**没有斜杠指令**。全部入口是两个界面元素：

| 元素 | 位置 | 做什么 |
| --- | --- | --- |
| 小铃铛 | 会话头部工具区（`conversation.session.header.utilities`，`order: 90`） | 点一下申请权限并立刻发一条测试通知；已授权时铃铛不透明，未授权时半透明，悬停提示写着当前状态 |
| 提示卡 | 窗口右下角，固定位置，最多 3 张 | 标题＝会话名，副标题＝这一轮已结束 + 点击后果；右上角 `×` 只关闭、不跳转；卡片本体点击才回到会话 |

出错时的提示卡用空心圆点区分（不是靠颜色）：权限被拒 → 提示「系统通知未授权 · 已打开「系统设置 › 通知」· 把 DeepSeek Harness 设为「横幅」」；环境里根本没有通知 API → 提示「这个环境没有系统通知 · 当前只有应用内提示 · 用 macOS 版 DSH 才有横幅」。

## 交互与动效

动效语法沿用交付宪章第二节，不另发明：**进场 200ms `cubic-bezier(0.23,1,0.32,1)`、退场 144ms `cubic-bezier(0.32,0,0.67,0)`（= 进场 × 0.72）、让位与微反馈 110ms**；只动 `transform` 与 `opacity`，零弹跳，全部用 `transition` 以便随时打断。

| 状态 | 表现 |
| --- | --- |
| 出现 | 从下方 6px 淡入并落位，200ms；同时告诉用户它从右下角来 |
| 停留 | 前台 9 秒 / 后台 60 秒；指针悬停或键盘聚焦即暂停，移开接着走剩余时间 |
| 连续多条 | 一次只让一张进场，上一张动完（200ms）才轮到下一张；同屏最多 3 张，其余排队 |
| 同会话再来一条 | 不叠新卡，原地替换文案并重置计时，附 110ms 微反馈（和系统通知的 `tag` 替换语义一致） |
| 被新提示顶掉 | 最旧的一张先以 110ms 退场让位，新卡随后进场，不会两张同时动 |
| 点击 | 立刻跳转（不等动画），卡片同时 144ms 退场；和系统通知点击走同一个 `uiWorkspace.openSession` |
| 关闭 | `×` 独立点击区 22×22，`stopPropagation`，只关闭不跳转；标题与 `aria-label` 都写明「不会跳转」 |
| 出错 | 空心圆点 + 三段式文案（发生了什么 → 当前状态 → 下一步），不闪不抖 |

不抢焦点、不弹模态：提示卡默认不聚焦，键盘用户按 Tab 只会落到 `×` 上。你正在输入的输入框与提示层重叠时，整层按 `transform` 抬到输入框上方（在提示进场之前算好，所以看不见它跳）。

**`prefers-reduced-motion: reduce`**：CSS 里 `--mn-dur` 归零（`client.js` 的 `@media (prefers-reduced-motion: reduce)` 段），JS 侧再用 `prefersReducedMotion()` 挡掉内联微反馈，时长全部为 0；出现与消失仍是「有 / 没有」的明确切换，状态可辨识，只是不再移动。

## 已知限制与失败行为

- **只在 macOS 的 DSH 里有意义**：用的是渲染层的 Web `Notification`。在普通浏览器里打开同一个 Web GUI，通知由浏览器自己发、权限另算，插件不接管。
- **权限没开就只有应用内提示**：`systemNotify()` 在 `Notification.permission !== 'granted'` 时直接返回 `false`。这是设计，不是故障。
- **首次授权必须由用户手势触发**：页面加载时自动请求会被系统拒绝，所以权限只在点铃铛时申请；`denied` / `default` 时点铃铛打开的是**系统设置**，不是权限对话框。
- **不区分「正常结束」与「被打断」**：当前任何「运行中 → 已停止」都会通知，包括你手按停止的那一轮——没有「被打断默认静音」这套规则。宿主的状态事件只给 `(sessionId, running)`，没有中断标志，插件无从判断。
- **没有 AppleScript / `osascript` / Script Editor / 终端通道**：宿主没有 `uiWorkspace` 时，点击横幅只会把窗口拉到前台，不会打开任何外部应用或编辑器。
- **依赖宿主两个契约**：事件名 `api-session/status`，以及 `sessions.list` 快照的 `byId[]` 字段（`title` / `displayTitle` / `running` / `origin` / `parentId` / `blank`，兼容旧字段 `label` / `parentSessionId`）。只有 `remote.$on` 不可用或订阅抛错时才启用 800 ms 轮询；事件名改了但订阅仍成功不会自动切换。
- **补跳只有 90 秒窗口**：点横幅若只把窗口拉到前台、没触发 `onclick`，靠 `window` 的 `focus` 事件补跳一次；超过 `PENDING_TTL_MS` 不再跳。
- **只在本窗口内可见**：应用内提示是页面里的 `position: fixed` 层（`z-index: 2147483000`），盖不住别的应用的窗口，也盖不住全屏应用；横幅落在哪块屏幕由 macOS 决定。
- **节流写死**：`THROTTLE_MS = 2000`，同一会话 2 秒内的第二次结束不会重复发横幅。

## 兼容性

| 项 | 范围 | 依据 |
| --- | --- | --- |
| DSH | `>=0.2.2-rc.1 <0.3.0` | `package.json` 的 `engines.dsh`；2026-11-29 对 `0.2.2-rc.5` 做过契约静态核对，见 `CHANGELOG.md` 0.1.1 的证据表 |
| Node | `>=20` | 只用标准 ESM 与浏览器 API，无运行时依赖 |
| 平台 | macOS | 系统通知与应用内提示的组合是为 macOS 的横幅抑制行为设计的 |

声明的是**源码与类型契约**的兼容范围，不是范围内每个版本都跑过；`0.3.0` 尚未发布（2026-12-01 时 npm 上 DSH 最新为 `0.2.2-rc.5`，另有 `0.2.3-alpha.3`），适配计划见 `ROADMAP.md`。

## 更新计划

见 [ROADMAP.md](./ROADMAP.md)。当前段：`0.1.x` 维护——只修体验，不加能力。

## 卸载与回滚

```
plugin_manager({ action: "set_bundle", target: "dsh-macos-notifier", enabled: false })
plugin_manager({ action: "remove_bundle", target: "dsh-macos-notifier" })
```

手动安装的按相反顺序做：从 profile 的 `dsh.profile.bundles` 里删掉 `"dsh-macos-notifier"`，从 `dependencies` 里删掉那一行，重启 DSH。

回滚很干净：插件不写状态文件、不起进程、不改宿主配置，唯一的残留是 `localStorage` 的 `dsh.macos-notifier.pending`（90 秒自动失效），可手动清掉。升级回旧版本用 `plugin_manager` 指定版本即可，提示卡图层在下次启动时会被清空重建。

## License

MIT © 2026 veritaswiki
