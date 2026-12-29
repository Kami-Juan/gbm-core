import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  project: ['src/**/*.{ts,tsx,css}', 'scripts/**/*.ts'],
  paths: {
    '@/*': ['src/renderer/src/*'],
    '@shared/*': ['src/shared/*']
  },
  // PROTOTYPE (#26): shadcn components export more than the screens use.
  ignoreIssues: { 'src/renderer/src/components/ui/**': ['exports', 'types'] }
}

export default config
