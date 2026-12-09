import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { app, BrowserWindow, shell } from 'electron'

// The page the window loads, and the only origin whose IPC calls are accepted.
export function rendererEntryUrl(): string {
  const devServerUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL

  return devServerUrl ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

// Index.html carries the CSP meta tag. electron.vite.config.ts injects a
// restrictive policy for production and a HMR-friendly one during dev.
export function createWindow(entryUrl: string): BrowserWindow {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'GBM Core',
    backgroundColor: '#fafafa',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  window.once('ready-to-show', () => {
    window.show()
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }

    return { action: 'deny' }
  })

  void window.loadURL(entryUrl)

  return window
}
