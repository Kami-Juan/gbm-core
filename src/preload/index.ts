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
  system: {
    health: () => ipcRenderer.invoke('system:health')
  }
}

contextBridge.exposeInMainWorld('api', api)
