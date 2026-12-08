import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  project: ['src/**/*.{ts,tsx,css}'],
  paths: {
    '@/*': ['src/renderer/src/*'],
    '@shared/*': ['src/shared/*']
  },
  ignoreDependencies: [
    // Installed here so every backend ticket shares one lockfile. They become
    // reachable in later slices: database and auth (#3, #4).
    'better-auth',
    'drizzle-kit',
    'drizzle-orm',
    'pg',
    'uuidv7',
    '@types/pg'
  ]
}

export default config
