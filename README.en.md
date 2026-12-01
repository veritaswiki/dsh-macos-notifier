# dsh-macos-notifier — one notification when a session finishes

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![DSH](https://img.shields.io/badge/dsh-%3E%3D0.2.2--rc.1%20%3C0.3.0-lightgrey)
![npm](https://img.shields.io/npm/v/dsh-macos-notifier)

> When a session finishes its turn, post a macOS notification titled with the session name — clicking it returns to that session — and **always** show an in-app card in the bottom-right corner: 9 seconds while the window is focused, 60 seconds while it is in the background. Both channels are driven by the DSH renderer itself: no child process, no `osascript`, no state file.

## What this is

- A **maintenance-level** DSH plugin that does exactly one thing: "the session finished — tell me". No new capabilities.
- Two channels at once: the system notification (needs permission) and an **always shown** in-app card, so a banner that macOS suppresses to silent never makes you miss the turn.
- A small bell in the session header, there to prove the channel works.

**What it does not do** (the third sentence, to block misuse):

- It is not an **alert center**: one event kind, no severity, no type, no aggregation policy.
- It is not a **history list**: nothing is stored, a dismissed card is gone — history lives in the session list.
- It does not **replace Notification Center**: display, silencing, Focus, and grouping are all macOS decisions; the plugin only delivers once.

## 30-second setup

**Option A: let the agent install it with `plugin_manager`** (recommended)

Say "install `dsh-macos-notifier`" inside DSH; the agent runs:

```
plugin_manager({ action: "install_bundle", target: "github:veritaswiki/dsh-macos-notifier" })
plugin_manager({ action: "set_bundle", target: "dsh-macos-notifier", enabled: true })
```

Already cloned? Use `file:/abs/path/to/dsh-macos-notifier` as `target`.

**Option B: attach it to a profile by hand**

1. Put the repository anywhere, referred to below as `/abs/path/to/dsh-macos-notifier`.
2. Edit `~/.dsh/profiles/<profile>/package.json`: add `"dsh-macos-notifier": "link:/abs/path/to/dsh-macos-notifier"` to `dependencies`, and `"dsh-macos-notifier"` to the `dsh.profile.bundles` array.
3. Install dependencies in the profile directory (DSH also does this on the next start), then restart DSH.

**Option C: npm**

`plugin_manager({ action: "install_bundle", target: "dsh-macos-notifier" })`, or pin `"dsh-macos-notifier": "0.1.2"` in the profile `dependencies`.

To actually see banners, allow notifications and pick Banners for **DeepSeek Harness** in **System Settings → Notifications**; the header bell can request permission for you — macOS only honours a request made inside a user gesture.

## How it works

**Host interface layer.** The client subscribes to `remote.$on('api-session/status', (sessionId, running) => …)` and accepts only the `true` → `false` edge: mid-run flapping and duplicate events never fire. When the subscription is unavailable it falls back to reading the `sessions.list` snapshot every 800 ms and comparing the `running` field. `index.js` is an empty no-op plugin whose only job is to keep one toggleable Loader entry in the profile; it does nothing on the host side.

**Data layer.** The title comes from the session snapshot `byId[sessionId].title`, falling back to `displayTitle`, then the legacy `label`, then `DSH`. The subtitle is one fixed sentence — "Turn finished — click to return to this session" — **not** a summary of the last reply. Sessions with `origin === 'subagent'`, a parent session (`parentId` / legacy `parentSessionId`), or `blank === true` are filtered out; Agent Teams members run as subagent sessions, so the same rule covers them (the host marks them with `origin: 'subagent'`; there is no separate Teams branch).

**UI layer.** The system notification uses the renderer's `new Notification(title, { body, tag: 'dsh-session-<id>' })`; `tag` makes banners for one session replace each other instead of stacking, and the click handler calls the host's `uiWorkspace.openSession(sessionId)` to return to that session. The in-app card is imperative DOM inside a `[data-mn-layer]` container on `body`, not a React slot, so any page can show it; styles are injected once through the `shell.overlay` slot and removed with the plugin.

## Configuration

**There is no settings page** and no Config schema: `index.js`'s `apply()` is empty, so nothing in the UI can be changed. Only code constants and the system permission are tunable:

| Key | Where | Type | Default | What changing it does |
| --- | --- | --- | --- | --- |
| Foreground lifetime | `client.js` `announce()` | number(ms) | `9000` | How long a card stays while the window is visible and focused; hovering or keyboard focus pauses the countdown |
| Background lifetime | `client.js` `announce()` | number(ms) | `60000` | How long a card stays while the window is hidden or unfocused, so it is still there when you come back |
| `THROTTLE_MS` | `client.js` | number(ms) | `2000` | Minimum gap between two **system notifications** for one session; the second one inside the window posts no banner (the in-app card is not throttled) |
| `MAX_TOASTS` | `client.js` | number | `3` | Visible cards at once; beyond that the oldest leaves first and the rest queue |
| `MOTION` | `client.js` | object | enter `200` / exit `144` / yield `110` / micro `110` | Motion tiers, see below; larger is only slower, never smoother |
| `PENDING_TTL_MS` | `client.js` | number(ms) | `90000` | How long the pending jump target stays in `localStorage`; older targets are dropped |
| `PENDING_KEY` | `client.js` | string | `dsh.macos-notifier.pending` | Storage key for the pending target; changing it discards targets left by older versions |
| `dsh.client.immediately` | `package.json` | boolean | `true` | Loads the client module with the host; `false` starts watching a step later and may miss the first completion |
| System notification permission | System Settings → Notifications → DeepSeek Harness | enum | not granted | Without it there is no banner; the in-app card still appears, and the plugin never opens the pane for you silently |

**Invalid values**: every duration is "milliseconds with a `|| default` fallback" — `0`, `NaN`, and non-numbers collapse to the default, so a card can never stay forever; a negative value dismisses immediately. A `MAX_TOASTS` below 1 means no card ever enters (nothing crashes, the cards are simply off).

## Commands and UI

This plugin has **no slash commands**. Everything is two UI elements:

| Element | Where | What it does |
| --- | --- | --- |
| Bell | Session header utilities (`conversation.session.header.utilities`, `order: 90`) | One click requests permission and sends a test notification immediately; opaque when granted, translucent when not, and the hover text states which |
| Card | Bottom-right corner, fixed, at most 3 | Title = session name, subtitle = turn finished plus the click consequence; the `×` only dismisses, the card body is what navigates |

Failures are marked with a hollow dot rather than a colour: a denied permission shows "Not authorized — opened System Settings › Notifications — set DeepSeek Harness to Banners"; an environment without the Notification API shows "No system notifications here — in-app notice only — the macOS app is what posts banners".

## Interaction and motion

The motion grammar follows the delivery charter, section 2: **enter 200ms `cubic-bezier(0.23,1,0.32,1)`, exit 144ms `cubic-bezier(0.32,0,0.67,0)` (= enter × 0.72), yield and micro-feedback 110ms**; only `transform` and `opacity` animate, zero bounce, everything is a `transition` so it stays interruptible.

| State | Behaviour |
| --- | --- |
| Appearing | Fades in from 6px below into place over 200ms, which also says where it came from |
| Staying | 9s focused / 60s unfocused; pointer hover or keyboard focus pauses the countdown and resuming keeps the remaining time |
| Several at once | One card enters at a time — the next waits for the current 200ms entry; at most 3 visible, the rest queue |
| Same session again | No second card: text is replaced in place, the timer resets, plus a 110ms micro feedback (matching the system banner's `tag` replacement) |
| Pushed out by a newer one | The oldest yields with a 110ms exit first, then the new card enters; two cards never move at the same time |
| Click | Navigates immediately (no waiting on animation) while the card exits over 144ms, through the same `uiWorkspace.openSession` as a banner click |
| Dismiss | The `×` has its own 22×22 hit area and `stopPropagation`: dismiss only, never navigate; both `title` and `aria-label` say so |
| Failure | Hollow dot plus three-part copy (what happened → current state → next step), no flicker |

No focus stealing, no modal: cards are not focused by default, so keyboard users only reach the `×` by Tab. When the card stack would cover the input you are typing in, the whole layer lifts above the field with `transform` — computed before the card enters, so the lift is never seen moving.

**`prefers-reduced-motion: reduce`**: the CSS block in `client.js` sets `--mn-dur` to zero and `prefersReducedMotion()` additionally suppresses the inline micro feedback, so every duration is 0; appearing and disappearing remain a clear shown/not-shown switch — the state is still readable, it just stops moving.

## Known limits and failure behaviour

- **Only meaningful in DSH on macOS**: it uses the renderer's Web `Notification`. In a plain browser the browser posts its own notifications with its own permission; this plugin does not take over.
- **No permission means the in-app card only**: `systemNotify()` returns `false` whenever `Notification.permission !== 'granted'`. That is the design, not a fault.
- **The first grant needs a user gesture**: a request at page load is rejected by the system, so permission is only asked for on a bell click; on `denied` / `default` that click opens **System Settings**, not a permission dialog.
- **No distinction between "finished" and "interrupted"**: every `running → false` transition notifies, including a turn you stopped by hand — there is no "muted when interrupted" rule. The host's status event carries only `(sessionId, running)`, with no interruption flag to branch on.
- **No AppleScript / `osascript` / Script Editor / terminal channel**: when the host has no `uiWorkspace`, clicking a banner only brings the window forward; it never opens an external app or editor.
- **Depends on two host contracts**: the `api-session/status` event name, and the `sessions.list` snapshot's `byId[]` fields (`title` / `displayTitle` / `running` / `origin` / `parentId` / `blank`, plus legacy `label` / `parentSessionId`). The 800 ms polling only starts when `remote.$on` is unavailable or throws; an event-name change with a still-successful subscription does not switch it on.
- **The fallback jump lasts 90 seconds**: if clicking a banner only brings the window forward without firing `onclick`, a `focus` listener jumps once; past `PENDING_TTL_MS` it does not.
- **Visible only inside this window**: the in-app card is a page-level `position: fixed` layer (`z-index: 2147483000`); it cannot cover other apps' windows or a full-screen app, and macOS decides which display a banner appears on.
- **The throttle is hard-coded**: `THROTTLE_MS = 2000`; a second completion within two seconds posts no second banner.

## Compatibility

| Item | Range | Basis |
| --- | --- | --- |
| DSH | `>=0.2.2-rc.1 <0.3.0` | `engines.dsh` in `package.json`; contract-level static verification against `0.2.2-rc.5` on 2026-11-29, evidence table in `CHANGELOG.md` 0.1.1 |
| Node | `>=20` | Standard ESM and browser APIs only, no runtime dependencies |
| Platform | macOS | The notification plus in-app card pairing is designed around macOS banner suppression |

What is declared is source and type-contract compatibility, not a run of every version in range; `0.3.0` is not published yet (as of 2026-12-01 npm has DSH `0.2.2-rc.5` as latest, plus `0.2.3-alpha.3`), and adaptation is tracked in `ROADMAP.md`.

## Roadmap

See [ROADMAP.md](./ROADMAP.md). Current band: `0.1.x` maintenance — experience fixes only, no new capabilities.

## Uninstall and rollback

```
plugin_manager({ action: "set_bundle", target: "dsh-macos-notifier", enabled: false })
plugin_manager({ action: "remove_bundle", target: "dsh-macos-notifier" })
```

For a manual install, reverse the steps: drop `"dsh-macos-notifier"` from `dsh.profile.bundles`, drop the `dependencies` line, restart DSH.

Rollback is clean: no state files, no processes, no host configuration changes — the only residue is the `localStorage` key `dsh.macos-notifier.pending`, which expires after 90 seconds and can be cleared by hand. Install an older version to roll back the code; the card layer is recreated on the next start.

## License

MIT © 2026 veritaswiki
