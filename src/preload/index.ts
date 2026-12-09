import { contextBridge, ipcRenderer } from 'electron'

import type { PreloadApi } from '../shared/api'

const api: PreloadApi = {
  runtime: {
    platform: process.platform,
    versions: {
      chrome: process.versions.chrome,
      electron: process.versions.electron,
      node: process.versions.node
    }
  },
  auth: {
    signIn: (input) => ipcRenderer.invoke('auth:sign-in', input),
    getSession: () => ipcRenderer.invoke('auth:get-session'),
    signOut: () => ipcRenderer.invoke('auth:sign-out'),
    changePassword: (input) => ipcRenderer.invoke('auth:change-password', input)
  },
  system: {
    health: () => ipcRenderer.invoke('system:health')
  }
}

contextBridge.exposeInMainWorld('api', api)
