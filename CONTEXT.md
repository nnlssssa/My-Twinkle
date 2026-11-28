# Context

This repository is a modified copy of Twinkle Tray, an Electron app for Windows that controls monitor brightness from the system tray. Keep this fork self-contained: do not pull or merge from upstream, because upstream changes will undo the local modifications described below.

## Running and building

- `npm install`
- `npm start` (development; serves the renderer on localhost:3000)
- `npm run parcel-build` then `npm run electron-build` (packaging)

## Local modifications

### Updates are disabled permanently

- `src/electron.js`: `checkForUpdates`, `getLatestUpdate`, and `runUpdate` are no-ops, and the default `checkForUpdates` setting is `false`.
- `src/settings-preload.js` and `src/panel-preload.js`: `getUpdate`, `checkForUpdates`, `installUpdate`, and `dismissUpdate` do nothing.
- `src/components/SettingsWindow.jsx`: automatic-update and release-channel controls were removed; only the version text remains.
- `src/components/BrightnessPanel.jsx`: the update bar was removed.
- Do not restore these paths or re-enable update checks. This fork intentionally never downloads or runs an upstream installer.

### Widget refresh control

- `src/components/BrightnessPanel.jsx`: a refresh icon (`\xE72C`) sits in the bottom-right titlebar icon row. Its handler calls `window.refreshDisplays()` and is ignored while `state.isRefreshing` is true.
- `src/panel-preload.js`: `refreshDisplays()` sends `full-refresh` with `true`.
- `src/electron.js`: the `full-refresh` handler calls `refreshMonitors(true, true, true)`, meaning full inventory, bypass rate limit, bypass idle guard, then re-send `monitors-updated`.
- A full scan enumerates WMI/Win32/DDC-CI devices and can take tens of seconds, so keep it user-triggered rather than running it on every panel open.
- Known behavior: a monitor that was powered off while the app started may be absent from the panel until this button is pressed.

## Key files

- `src/electron.js` — main process, monitor refresh orchestration, IPC handlers.
- `src/Monitors.js` — monitor inventory and DDC/CI capability scanning in the worker.
- `src/components/BrightnessPanel.jsx` — tray flyout UI.
- `src/components/SettingsWindow.jsx` — settings UI.
- `src/panel-preload.js`, `src/settings-preload.js` — renderer-to-main bridges.
- `src/css/panel.scss` — flyout layout; on Windows 11 the titlebar row moves to the bottom.
- `src/localization/en.json` — UI strings; `GENERIC_REFRESH_DISPLAYS` already exists in every locale.

## Conventions

- Keep edits minimal and do not add inline code comments.
- Verify with `node --check` on changed `.js` files and a Babel transform on changed `.jsx` files, or run `npm run parcel-build`.
- Do not add machine-specific paths, account names, emails, or remote URLs to this repository.
