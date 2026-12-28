// Test support: the app's own logger, writing to memory.
import { createLogger } from './logger'

export function captureLogger() {
  let output = ''
  const logger = createLogger(
    { LOG_LEVEL: 'trace' },
    {
      write: (line) => {
        output += line
      }
    }
  )

  return { logger, output: () => output }
}
