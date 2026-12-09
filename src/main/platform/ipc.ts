import type { IpcMain } from 'electron'

import { AppError, toErrorEnvelope } from './errors'
import { createId } from './ids'
import type { Router } from './router'
import { isAppFrame } from './sender'

// One IPC channel per procedure, answered only for the app's own top frame.
export function registerIpcHandlers(ipcMain: IpcMain, router: Router, entryUrl: string): void {
  for (const channel of router.channels) {
    ipcMain.handle(channel, (event, input: unknown) => {
      if (!isAppFrame(event.senderFrame, event.sender.mainFrame, entryUrl)) {
        return toErrorEnvelope(
          new AppError('forbidden', 'Origen de la solicitud no permitido.', {
            reason: 'untrusted_sender'
          }),
          createId()
        )
      }

      return router.dispatch(channel, input)
    })
  }
}
