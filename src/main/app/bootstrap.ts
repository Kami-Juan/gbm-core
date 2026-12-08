import { app, BrowserWindow } from 'electron'

import { loadEnv } from '../platform/env'
import { createLogger } from '../platform/logger'
import { createWindow } from './window'

export async function bootstrap(): Promise<void> {
  const env = loadEnv()
  const logger = createLogger(env)

  await app.whenReady()

  logger.info(
    { databaseUrlConfigured: Boolean(env.DATABASE_URL), platform: process.platform },
    'starting GBM Core'
  )

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
}
