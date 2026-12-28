import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { pino } from 'pino'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createSessionStore, type SessionEncryption } from './session-store'

let directory: string
let lines: string[]

const logger = pino({ level: 'warn' }, { write: (line: string) => lines.push(line) })

function encryption({ shouldReEncrypt = false, key = 'k1:' } = {}): SessionEncryption {
  return {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (value) => Buffer.from(key + value),
    decryptStringAsync: async (value) => {
      const text = value.toString()

      if (!/^k\d:/.test(text)) {
        throw new Error('cannot decrypt')
      }

      return { result: text.slice(3), shouldReEncrypt }
    }
  }
}

const open = (options?: Parameters<typeof encryption>[0], filePath = join(directory, 'session')) =>
  createSessionStore({ filePath, encryption: encryption(options), logger })

beforeEach(async () => {
  lines = []
  directory = await mkdtemp(join(tmpdir(), 'gbm-store-'))
})

afterEach(() => rm(directory, { recursive: true, force: true }))

describe('session store', () => {
  it('reads nothing, quietly, when nothing was saved', async () => {
    await expect(open().read()).resolves.toBeNull()
    expect(lines).toEqual([])
  })

  it('treats a file it cannot decrypt as no session, and warns', async () => {
    await writeFile(join(directory, 'session'), 'garbage')

    await expect(open().read()).resolves.toBeNull()
    expect(lines.join('')).toContain('could not read the saved session')
  })

  it('keeps the token in memory when the file cannot be written', async () => {
    const store = open(undefined, join(directory, 'missing', 'session'))

    await store.write('token-1')

    await expect(store.read()).resolves.toBe('token-1')
    expect(lines.join('')).toContain('will not survive a restart')
  })

  it('re-encrypts the token when the encryption key was rotated', async () => {
    await open().write('token-1')

    await open({ shouldReEncrypt: true, key: 'k2:' }).read()

    await expect(readFile(join(directory, 'session'), 'utf8')).resolves.toBe('k2:token-1')
  })

  // Chromium's "v10" on Linux is a key built into every installation: no keyring was found.
  const fixedKey: SessionEncryption = {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (value) => Buffer.from(`v10${value}`),
    decryptStringAsync: async (value) => ({
      result: value.toString().slice(3),
      shouldReEncrypt: false
    })
  }

  const openWithFixedKey = (platform: NodeJS.Platform) =>
    createSessionStore({
      filePath: join(directory, 'session'),
      encryption: fixedKey,
      logger,
      platform
    })

  it('keeps the token in memory when Linux only offers the built-in key', async () => {
    const store = openWithFixedKey('linux')

    await store.write('token-1')

    await expect(store.read()).resolves.toBe('token-1')
    await expect(readFile(join(directory, 'session'))).rejects.toThrow(/ENOENT/)
    expect(lines.join('')).toContain('will not survive a restart')
  })

  it('discards a session saved with the built-in key', async () => {
    await writeFile(join(directory, 'session'), 'v10token-1')

    await expect(openWithFixedKey('linux').read()).resolves.toBeNull()
    await expect(readFile(join(directory, 'session'))).rejects.toThrow(/ENOENT/)
  })

  it.each(['darwin', 'win32'] as const)(
    'saves a "v10" ciphertext on %s, where the key is the system\'s',
    async (platform) => {
      await openWithFixedKey(platform).write('token-1')

      await expect(openWithFixedKey(platform).read()).resolves.toBe('token-1')
    }
  )
})
