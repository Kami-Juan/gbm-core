import { app, BrowserWindow, ipcMain } from 'electron'

import { connectDatabase } from '../db/client'
import { assertDatabaseReady } from '../db/readiness'
import { createProcedures } from '../modules'
import { loadEnv } from '../platform/env'
import { registerIpcHandlers } from '../platform/ipc'
import { createLogger } from '../platform/logger'
import { createRouter } from '../platform/router'
import { createWindow, rendererEntryUrl } from './window'

export async function bootstrap(): Promise<void> {
  // First, so that any failure below can be shown in a dialog.
  await app.whenReady()

  const env = loadEnv()
  const logger = createLogger(env)

  logger.info({ platform: process.platform }, 'starting GBM Core')

  const database = await connectDatabase(env.DATABASE_URL, logger)
  app.on('will-quit', () => void database.close())
  await assertDatabaseReady(database.db)

  const router = createRouter(createProcedures({ db: database.db }), { logger })
  const entryUrl = rendererEntryUrl()

  registerIpcHandlers(ipcMain, router, entryUrl)
  createWindow(entryUrl)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(entryUrl)
    }
  })
}
