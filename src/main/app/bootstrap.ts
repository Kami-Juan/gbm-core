import { join } from 'node:path'

import { app, BrowserWindow, ipcMain, safeStorage } from 'electron'

import { createAuth } from '../auth/auth'
import { connectDatabase, type DbClient } from '../db/client'
import { assertDatabaseReady } from '../db/readiness'
import { createProcedures } from '../modules'
import { loadEnv } from '../platform/env'
import { registerIpcHandlers } from '../platform/ipc'
import { createLogger } from '../platform/logger'
import { createRouter } from '../platform/router'
import { createSessionStore } from '../platform/session-store'
import { createWindow, rendererEntryUrl } from './window'

export async function bootstrap(): Promise<void> {
  // First, so that any failure below can be shown in a dialog.
  await app.whenReady()

  const env = loadEnv()
  const logger = createLogger(env)

  logger.info({ platform: process.platform }, 'starting GBM Core')

  if (!env.BETTER_AUTH_SECRET) {
    throw new Error('Falta BETTER_AUTH_SECRET (32 caracteres o más) en el archivo .env.')
  }

  const database = await connectDatabase(env.DATABASE_URL, logger)
  app.on('will-quit', () => void database.close())
  await assertDatabaseReady(database.db)

  const secret = env.BETTER_AUTH_SECRET
  const authFor = (db: DbClient) => createAuth(db, secret, logger)
  const auth = authFor(database.db)
  const sessionStore = createSessionStore({
    filePath: join(app.getPath('userData'), 'auth.session'),
    encryption: safeStorage,
    logger
  })
  const procedures = createProcedures({ db: database.db, auth, authFor, sessionStore })
  const router = createRouter(procedures, { logger })
  const entryUrl = rendererEntryUrl()

  registerIpcHandlers(ipcMain, router, entryUrl)
  createWindow(entryUrl)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(entryUrl)
    }
  })
}
