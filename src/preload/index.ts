import { contextBridge } from 'electron'

import type { PreloadApi } from '../shared/api'

const api: PreloadApi = {
  runtime: {
    platform: process.platform,
    versions: {
      chrome: process.versions.chrome,
      electron: process.versions.electron,
      node: process.versions.node
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
