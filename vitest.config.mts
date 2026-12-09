import { resolve } from 'node:path'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve('src/shared')
    }
  },
  test: {
    // Database tests share gbm_core_test and truncate it, so files run one at a time.
    fileParallelism: false,
    projects: [
      {
        extends: true,
        test: {
          name: 'main',
          environment: 'node',
          include: ['src/**/*.test.ts'],
          globalSetup: ['scripts/test-db.ts']
        }
      }
    ]
  }
})
