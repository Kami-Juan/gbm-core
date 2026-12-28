// Test support: runs an npm script against a database, the way an operator does.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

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
