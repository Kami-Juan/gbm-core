import { resolve } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin } from 'vite'

const sharedAlias = { '@shared': resolve('src/shared') }

const baseCsp = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:"
]

const developmentCsp = [
  ...baseCsp,
  "script-src 'self' 'unsafe-inline'",
  "connect-src 'self' ws://localhost:* ws://127.0.0.1:*"
].join('; ')

const productionCsp = [...baseCsp, "script-src 'self'", "connect-src 'self'"].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'gbm-core:content-security-policy',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        return html.replace('__CSP__', context.server ? developmentCsp : productionCsp)
      }
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: sharedAlias }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: sharedAlias }
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve('src/renderer/src'),
        ...sharedAlias
      }
    },
    plugins: [react(), tailwindcss(), contentSecurityPolicy()]
  }
})
