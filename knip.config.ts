import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  project: ['src/**/*.{ts,tsx,css}', 'scripts/**/*.ts'],
  paths: {
    '@/*': ['src/renderer/src/*'],
    '@shared/*': ['src/shared/*']
  },
  // Installed up front so every backend ticket shares one lockfile. It becomes
  // reachable in the auth slices (#4, #5).
  ignoreDependencies: ['better-auth']
}

export default config
