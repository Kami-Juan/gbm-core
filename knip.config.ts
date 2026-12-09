import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  project: ['src/**/*.{ts,tsx,css}', 'scripts/**/*.ts'],
  paths: {
    '@/*': ['src/renderer/src/*'],
    '@shared/*': ['src/shared/*']
  }
}

export default config
