const { BrowserWindow, screen } = require('electron')

// One always-on-top, mouse-ignoring, solid-black overlay per (monitor) display.
// Keyed by the same key the rest of the app uses for a monitor (monitor.key).
const overlays = new Map()

const dimmerMarkup = () => {
  const html = `<!DOCTYPE html><html><head><style>html,body{margin:0;padding:0;width:100%;height:100%;background:transparent;overflow:hidden}#dim{position:fixed;top:0;left:0;width:100%;height:100%;background:#000;opacity:0}</style></head><body><div id="dim"></div></body></html>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}

const clampPct = (level) => {
  const value = Number(level)
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

// Map a Twinkle Tray monitor to an Electron display.
// 1) Exact physical-bounds match: win32 sourceMode bounds are physical pixels,
//    Electron display bounds are DIPs, so scale them by the display scale factor.
// 2) Name fallback for monitors without bounds (e.g. WMI entries).
const matchDisplay = (monitor, displays) => {
  const mb = monitor.bounds
  if (mb) {
    const mx = (mb.position?.x != null ? mb.position.x : mb.x)
    const my = (mb.position?.y != null ? mb.position.y : mb.y)
    const mw = mb.width
    const mh = mb.height

    if (mx != null && my != null && mw > 0 && mh > 0) {
      for (const display of displays) {
        const scaled = {
          x: Math.round(display.bounds.x * display.scaleFactor),
          y: Math.round(display.bounds.y * display.scaleFactor),
          width: Math.round(display.bounds.width * display.scaleFactor),
          height: Math.round(display.bounds.height * display.scaleFactor)
        }
        if (Math.abs(scaled.x - mx) <= 2 &&
            Math.abs(scaled.y - my) <= 2 &&
            Math.abs(scaled.width - mw) <= 2 &&
            Math.abs(scaled.height - mh) <= 2) {
          return display
        }
      }
    }
  }

  const name = String(monitor.name || "").toLowerCase().trim()
  if (name) {
    return displays.find(d => String(d.label || "").toLowerCase().includes(name)) || null
  }

  return null
}

const setOverlayOpacity = (win, opacity) => {
  if (!win || win.isDestroyed()) return
  win.webContents.executeJavaScript(`document.getElementById('dim').style.opacity = ${(opacity / 100).toFixed(4)}`).catch(() => { })
}

const createOverlay = (monitorKey, display, opacity) => {
  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    show: false,
    enableLargerThanScreen: true,
    title: "Twinkle Tray Dimmer",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  })

  win.setAlwaysOnTop(true, "floating")
  win.setIgnoreMouseEvents(true)

  win.on('closed', () => {
    if (overlays.get(monitorKey) === win) overlays.delete(monitorKey)
  })

  win.webContents.once('did-finish-load', () => {
    setOverlayOpacity(win, opacity)
    if (!win.isDestroyed()) win.showInactive()
    // On Windows, showing a window clamps it to the work area. Re-applying the
    // full display bounds afterward makes the overlay cover the entire monitor
    // (including the region behind the taskbar).
    if (!win.isDestroyed()) win.setBounds(display.bounds)
  })
  win.loadURL(dimmerMarkup()).catch(() => { })

  overlays.set(monitorKey, win)
  return win
}

// Reconcile every overlay window against the current monitor + settings state.
const syncDimmerOverlays = (monitors = {}, dimmerDisplays = {}) => {
  try {
    const displays = screen.getAllDisplays()
    const activeKeys = new Set()

    for (const key in monitors) {
      const monitor = monitors[key]
      if (!monitor || !monitor.key) continue
      if (monitor.type === "none") continue

      const opacity = clampPct(dimmerDisplays?.[key])
      if (opacity <= 0) continue

      const display = matchDisplay(monitor, displays)
      if (!display) continue

      activeKeys.add(key)

      const existing = overlays.get(key)
      if (existing && !existing.isDestroyed()) {
        existing.setBounds(display.bounds)
        setOverlayOpacity(existing, opacity)
      } else {
        createOverlay(key, display, opacity)
      }
    }

    // Destroy overlays for monitors that are gone or no longer being dimmed.
    for (const [key, win] of overlays) {
      if (!activeKeys.has(key) && win && !win.isDestroyed()) {
        win.destroy()
        overlays.delete(key)
      }
    }
  } catch (e) {
    console.log("syncDimmerOverlays:", e)
  }
}

const destroyAllDimmerOverlays = () => {
  for (const [key, win] of overlays) {
    if (win && !win.isDestroyed()) win.destroy()
    overlays.delete(key)
  }
}

module.exports = {
  syncDimmerOverlays,
  destroyAllDimmerOverlays
}