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
  users: {
    list: (input) => ipcRenderer.invoke('users:list', input),
    get: (input) => ipcRenderer.invoke('users:get', input),
    create: (input) => ipcRenderer.invoke('users:create', input),
    update: (input) => ipcRenderer.invoke('users:update', input),
    deactivate: (input) => ipcRenderer.invoke('users:deactivate', input),
    reactivate: (input) => ipcRenderer.invoke('users:reactivate', input),
    resetPassword: (input) => ipcRenderer.invoke('users:reset-password', input)
  },
  roles: {
    list: (input) => ipcRenderer.invoke('roles:list', input),
    get: (input) => ipcRenderer.invoke('roles:get', input),
    create: (input) => ipcRenderer.invoke('roles:create', input),
    update: (input) => ipcRenderer.invoke('roles:update', input),
    delete: (input) => ipcRenderer.invoke('roles:delete', input)
  },
  clients: {
    list: (input) => ipcRenderer.invoke('clients:list', input),
    get: (input) => ipcRenderer.invoke('clients:get', input),
    create: (input) => ipcRenderer.invoke('clients:create', input),
    update: (input) => ipcRenderer.invoke('clients:update', input),
    delete: (input) => ipcRenderer.invoke('clients:delete', input)
  },
  projects: {
    list: (input) => ipcRenderer.invoke('projects:list', input),
    get: (input) => ipcRenderer.invoke('projects:get', input),
    create: (input) => ipcRenderer.invoke('projects:create', input),
    update: (input) => ipcRenderer.invoke('projects:update', input),
    delete: (input) => ipcRenderer.invoke('projects:delete', input)
  },
  system: {
    health: () => ipcRenderer.invoke('system:health')
  }
}

contextBridge.exposeInMainWorld('api', api)
