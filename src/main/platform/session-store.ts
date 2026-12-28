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
  platform?: NodeJS.Platform
}

// The token reaches disk only encrypted; otherwise it lives in memory until quit.
export function createSessionStore({
  filePath,
  encryption,
  logger,
  platform = process.platform
}: Options): SessionStore {
  let current: string | null = null

  const removeFile = () => rm(filePath, { force: true })

  // Without a keyring, Chromium on Linux still "encrypts", with a key built into every
  // installation, and tags the result "v10". macOS and Windows use the tag for real keys.
  const isObfuscationOnly = (ciphertext: Buffer) =>
    platform === 'linux' && ciphertext.subarray(0, 3).toString() === 'v10'

  async function persist(token: string): Promise<void> {
    // A previous token must not outlive the one that replaces it.
    await removeFile()

    try {
      if (await encryption.isAsyncEncryptionAvailable()) {
        const ciphertext = await encryption.encryptStringAsync(token)

        if (!isObfuscationOnly(ciphertext)) {
          await writeFile(filePath, ciphertext, { mode: 0o600 })

          return
        }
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

      const ciphertext = await readFile(filePath)

      if (isObfuscationOnly(ciphertext)) {
        await removeFile()

        return null
      }

      const { result, shouldReEncrypt } = await encryption.decryptStringAsync(ciphertext)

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
