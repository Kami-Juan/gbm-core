import { readFile, rm, writeFile } from 'node:fs/promises'

import type { Logger } from 'pino'

// The part of Electron's safeStorage the store needs.
export type SessionEncryption = {
  isAsyncEncryptionAvailable: () => Promise<boolean>
  encryptStringAsync: (value: string) => Promise<Buffer>
  decryptStringAsync: (value: Buffer) => Promise<{ result: string; shouldReEncrypt: boolean }>
}

// Holds the session token of this installation. It never leaves the main process.
export type SessionStore = {
  read: () => Promise<string | null>
  write: (token: string) => Promise<void>
  clear: () => Promise<void>
}

type Options = {
  filePath: string
  encryption: SessionEncryption
  logger: Logger
}

// The token reaches disk only encrypted; otherwise it lives in memory until quit.
export function createSessionStore({ filePath, encryption, logger }: Options): SessionStore {
  let current: string | null = null

  const removeFile = () => rm(filePath, { force: true })

  async function persist(token: string): Promise<void> {
    // A previous token must not outlive the one that replaces it.
    await removeFile()

    try {
      if (await encryption.isAsyncEncryptionAvailable()) {
        await writeFile(filePath, await encryption.encryptStringAsync(token), { mode: 0o600 })

        return
      }

      logger.warn('encryption unavailable: the session will not survive a restart')
    } catch (error) {
      logger.warn({ err: error }, 'could not save the session: it will not survive a restart')
    }
  }

  async function load(): Promise<string | null> {
    try {
      if (!(await encryption.isAsyncEncryptionAvailable())) {
        return null
      }

      const { result, shouldReEncrypt } = await encryption.decryptStringAsync(
        await readFile(filePath)
      )

      if (shouldReEncrypt) {
        await persist(result)
      }

      return result
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.warn({ err: error }, 'could not read the saved session')
      }

      return null
    }
  }

  return {
    async read() {
      current ??= await load()

      return current
    },
    async write(token) {
      current = token
      await persist(token)
    },
    async clear() {
      current = null
      await removeFile()
    }
  }
}
