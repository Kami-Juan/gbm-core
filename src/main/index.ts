import { app, dialog } from 'electron'

import { bootstrap } from './app/bootstrap'
import { describeError, errorMessage } from './platform/redaction'

void bootstrap().catch((error: unknown) => {
  console.error('GBM Core failed to start:', describeError(error))
  dialog.showErrorBox('GBM Core no pudo iniciar', errorMessage(error))
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
