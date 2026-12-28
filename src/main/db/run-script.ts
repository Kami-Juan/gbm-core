// Test support: runs an npm script against a database, the way an operator does.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const SEED_PASSWORD = 'initial-password'

// What `db:seed` needs; `overrides` replaces any of it.
export const seedEnv = (databaseUrl: string, overrides: Record<string, string> = {}) => ({
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret',
  SEED_ADMIN_USERNAME: 'admin',
  SEED_ADMIN_PASSWORD: SEED_PASSWORD,
  SEED_ADMIN_NAME: 'Administrador',
  ...overrides
})

export async function runScript(
  script: 'db:migrate' | 'db:seed',
  { args = [], env = {} }: { args?: string[]; env?: Record<string, string> }
) {
  try {
    const { stdout, stderr } = await run('npm', ['run', '--silent', script, '--', ...args], {
      env: { ...process.env, ...env }
    })

    return { exitCode: 0, output: stdout + stderr }
  } catch (error) {
    const failure = error as { code: number; stdout: string; stderr: string }

    return { exitCode: failure.code, output: failure.stdout + failure.stderr }
  }
}
