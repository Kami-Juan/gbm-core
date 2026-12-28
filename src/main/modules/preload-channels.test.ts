// `ipcRenderer.invoke` takes any string, so only this notices a channel that drifted.
import { pino } from 'pino'
import { expect, inject, it, vi } from 'vitest'

import type { PreloadApi } from '../../shared/api'
import { createAuth } from '../auth/auth'
import { createDatabase } from '../db/client'
import { createSessionStore, type SessionEncryption } from '../platform/session-store'
import { createProcedures } from '.'

const bridge = vi.hoisted(() => ({
  api: undefined as unknown,
  invoked: [] as string[]
}))

vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (_key: string, api: unknown) => {
      bridge.api = api
    }
  },
  ipcRenderer: {
    invoke: async (channel: string) => {
      bridge.invoked.push(channel)
    }
  }
}))

// Building the procedures queries nothing, so none of these is ever used.
function registeredChannels(): string[] {
  const logger = pino({ level: 'silent' })
  const { db } = createDatabase(inject('testDatabaseUrl'), logger)
  const auth = createAuth(db, 'test-secret-test-secret-test-secret', logger)
  const sessionStore = createSessionStore({
    filePath: 'unused',
    encryption: {} as SessionEncryption,
    logger
  })

  return createProcedures({ db, auth, authFor: () => auth, sessionStore }).map(
    (entry) => entry.channel
  )
}

it('exposes on window.api exactly the registered procedures', async () => {
  await import('../../preload')

  const { runtime: _runtime, ...modules } = bridge.api as PreloadApi

  for (const methods of Object.values(modules)) {
    for (const method of Object.values(methods)) {
      await (method as (input?: unknown) => Promise<unknown>)()
    }
  }

  expect(bridge.invoked.sort()).toEqual(registeredChannels().sort())
})
