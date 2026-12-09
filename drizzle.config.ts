import { defineConfig } from 'drizzle-kit'

import { loadEnv } from './src/main/platform/env'

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/main/db/schema/index.ts',
  out: './src/main/db/migrations',
  dbCredentials: { url: loadEnv().DATABASE_URL }
})
