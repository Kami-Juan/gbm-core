// PROTOTYPE (#26): the renderer alone in a browser, without Electron or PostgreSQL.
import { resolve } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/renderer',
  resolve: {
    alias: {
      '@': resolve('src/renderer/src'),
      '@shared': resolve('src/shared')
    }
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'prototype:no-csp',
      transformIndexHtml: { order: 'pre', handler: (html) => html.replace('__CSP__', '') }
    }
  ],
  server: { open: true }
})
