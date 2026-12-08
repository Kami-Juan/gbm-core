import { app, dialog } from 'electron'

import { bootstrap } from './app/bootstrap'

void bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)

  console.error('GBM Core failed to start:', error)
  dialog.showErrorBox('GBM Core no pudo iniciar', message)
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
