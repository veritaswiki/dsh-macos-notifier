# dsh-macos-notifier — macOS notifications when a session finishes

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![DSH](https://img.shields.io/badge/dsh-%3E%3D0.2.2--rc.1-lightgrey)

> Posts a macOS notification titled with the session name when that session finishes its turn; clicking it returns to that session. The notification is posted by the DSH renderer itself: no child process, no osascript, no state file.

## What it does

- Fires one macOS notification when a session goes from **running** to **stopped** — `onStatus()` only lets through the `prev === true && isRunning === false` edge, so mid-turn status flapping does not notify.
- The notification title is the **session name**: `byId[id].title` from the `sessions` snapshot, falling back to `label`, then to `DSH`.
- **Clicking the notification returns to that session**: `uiWorkspace.openSession(sessionId)`.
- Notifications for the same session replace each other instead of stacking: `tag` is always `dsh-session-<sessionId>`, and the same session is throttled for 2 seconds (`THROTTLE_MS = 2000`).
- Besides the system notification, an **in-app notice** is always posted (both channels fire on the same event): it disappears after 9 seconds in the foreground and 60 seconds in the background, with at most 3 on screen.
- A **small bell** in the session header utilities posts a test notification, to confirm the channel works.
- Subagent sessions, sessions with a parent session, and blank sessions are skipped (`isNotifiable()`).

## How it works

All the logic lives in `client.js` and runs inside the DSH renderer; `index.js` is an empty no-op plugin.

| Step | Implementation (`client.js`) |
| --- | --- |
| Trigger | `ctx.get('remote').$on('api-session/status', (sessionId, isRunning) => …)`, then `onStatus()` decides the edge |
| Poll fallback | When `remote.$on` is unavailable it degrades to `setInterval(…, 800)` comparing the `running` field of the snapshot |
| Session filter | `isNotifiable()` skips `origin === 'subagent'`, entries with `parentSessionId`, and `blank === true` |
| Title | `ctx.get('sessions')` snapshot `byId[sessionId].title` → fallback `label` → fallback `'DSH'` |
| System notification | `new Notification(title, { body, tag: 'dsh-session-' + sessionId, silent: false })` |
| Throttle | `THROTTLE_MS = 2000`, keyed by `sessionId`; inside the window it returns `false` |
| Click (main) | `n.onclick` → `ctx.get('uiWorkspace').openSession(sessionId)` |
| Click (fallback) | The target `sessionId` is written to `localStorage['dsh.macos-notifier.pending']` (`PENDING_TTL_MS = 90000`); `takePending()` runs on the `window` `focus` event |
| In-app notice | Imperative DOM: a `[data-mn-layer]` container on `document.body`, not routed through a React slot, at most 3 at a time |
| Bell | `slots.inject('conversation.session.header.utilities', …)`, `id: 'macos-notifier-action'`, `order: 90` |
| Style host | `slots.inject('shell.overlay', …)` registers only a `<style>` block, `id: 'macos-notifier-style'`, `order: 200`, removed on uninstall |
| Host side | `apply()` in `index.js` is empty; it only provides a loader entry that can be toggled |

Because the notification and the jump happen in the same renderer, the click handler already holds the `sessionId`:

- no child process: `index.js` has no imports, and `client.js` only uses the host-provided `require('react')` plus the browser `Notification` / DOM APIs;
- no osascript, so the notification is not attributed to another app;
- no state file and no custom URL scheme.

## Install

This is a DSH (Cordis) bundle; three ways to install it.

### A. Through `plugin_manager`

Ask the agent in DSH to install `dsh-macos-notifier`; it calls `plugin_manager`:

- `action: "install_bundle"`, `target` = an install spec:
  - local clone: `file:/abs/path/to/dsh-macos-notifier`
  - or the repository: `github:veritaswiki/dsh-macos-notifier`
- then `action: "set_bundle"` to enable it.

### B. Manually attach to a profile

1. Put the repository anywhere (referred to as `/abs/path/to/dsh-macos-notifier`).
2. Edit the profile's `package.json` (`~/.dsh/profiles/<profile>/package.json`):
   - add `"dsh-macos-notifier": "link:/abs/path/to/dsh-macos-notifier"` to `dependencies`
   - add `"dsh-macos-notifier"` to the `dsh.profile.bundles` array
3. Install dependencies in the profile directory (DSH also does this on its next start), then restart DSH.

### C. From source

1. `git clone https://github.com/veritaswiki/dsh-macos-notifier.git` anywhere.
2. Same as B, but write the dependency as `"dsh-macos-notifier": "file:/abs/path/to/dsh-macos-notifier"`.
3. Restart DSH.

### Dependencies

`client.js` only requires `react` (supplied by the host), and `index.js` has no imports at all. There is therefore nothing to install separately and no `@deepseek-ai/*` package is needed; the repository ships no `node_modules`.

### Allow notifications after installing

System Settings → Notifications → DeepSeek Harness → turn on **Allow Notifications**, style **Banners** or **Alerts**. Until that is on, no system banner is shown and only the in-app notice is visible.

## Configuration

There is **no settings page**: `apply()` in `index.js` is empty and there is no Config schema, so nothing is configurable from the UI. What exists are the code constants and the system permission below:

| Key | Location | Type | Default | Meaning |
| --- | --- | --- | --- | --- |
| `THROTTLE_MS` | `client.js` | number | `2000` | Minimum gap between two system notifications for one session (ms) |
| `PENDING_TTL_MS` | `client.js` | number | `90000` | Lifetime of the pending `sessionId` in `localStorage` (ms) |
| `PENDING_KEY` | `client.js` | string | `'dsh.macos-notifier.pending'` | `localStorage` key holding the pending target |
| Notice lifetime | `client.js` | number | `9000` (focused) / `60000` (unfocused) | Milliseconds before an in-app notice disappears |
| Notices on screen | `client.js` | number | `3` | Beyond that the oldest one is removed |
| `dsh.client.immediately` | `package.json` | boolean | `true` | The client module loads with the host |
| `dsh.bundle.patch` | `package.json` | string | `./cordis.patch.yml` | Bundle patch entry |
| Notification permission | System Settings → Notifications → DeepSeek Harness | enum | not granted | When not granted `systemNotify()` returns `false` and no banner is posted |

## Known limitations

- **macOS only, in practice**: this uses the renderer's web `Notification`. Opening the same web GUI in a normal browser sends notifications through that browser with its own permission, and this plugin does not take over.
- **No banner without permission**: `systemNotify()` returns `false` straight away when `Notification.permission !== 'granted'`, leaving only the in-app notice.
- **The user has to grant permission once**: it is requested only from the bell's click gesture (a request on page load is rejected by the system). When the state is `denied` or `default`, clicking the bell opens the system notification settings rather than a permission dialog.
- **Two host contracts**: the event name `api-session/status`, and the `sessions` snapshot fields (`byId[].title` / `label` / `running` / `origin` / `parentSessionId` / `blank`). If the host renames the event, the plugin degrades to polling every 800 ms; if the snapshot shape changes, it stops notifying. Everything is wrapped in try/catch: it does not throw and does not block the UI.
- **The click fallback expires after 90 seconds**: if clicking the banner only brings the window forward without firing `onclick`, the `focus` handler jumps once; past `PENDING_TTL_MS` it does not.
- **Not a notification centre**: no history, no grouping, nothing adjustable from the UI; the in-app notice is fixed to the bottom-right of the page (`z-index: 2147483000`).
- **Throttle is hard-coded**: `THROTTLE_MS = 2000` lives in `client.js`; a second turn ending within 2 seconds for the same session does not notify again.

## Files

| File | Purpose |
| --- | --- |
| `package.json` | bundle manifest: `dsh.bundle.patch` + `dsh.client` (web, immediate) |
| `cordis.patch.yml` | inserts the `macos-notifier` loader row (`insert.name` must equal the package name) |
| `index.js` | host side: empty plugin, only provides a togglable loader entry |
| `client.js` | all client logic: status edge, system notification, in-app notice, bell |
| `locale/zh.json`, `locale/en.json` | title and description for the plugin manager |
| `icon.svg` | plugin icon (used inside DSH) |
| `assets/icon-180.png` | 180×180 bitmap icon |

## Development

```bash
node --check index.js
node --check client.js
node scripts/sanitize-check.mjs
```

There is no automated test suite (no `test/` directory, no `test` script in `package.json`); CI runs only the syntax check and the sanitization gate.

`scripts/sanitize-check.mjs` is the sanitization gate: absolute home paths, private package scope, loopback addresses, private key material, internal address ranges, internal host names and token prefixes are all rejected; any hit exits with code 1.

## License

MIT © 2026 veritaswiki
