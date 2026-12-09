import type { IpcMain, IpcMainInvokeEvent } from 'electron'

import { AppError, toErrorEnvelope } from './errors'
import { createId } from './ids'
import type { Router } from './router'
import { isAppUrl } from './sender'

// One IPC channel per procedure, answered only for the app's own top frame.
export function registerIpcHandlers(ipcMain: IpcMain, router: Router, appUrl: string): void {
  for (const channel of router.channels) {
    ipcMain.handle(channel, (event, input: unknown) => {
      if (!isFromApp(event, appUrl)) {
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

function isFromApp({ sender, senderFrame }: IpcMainInvokeEvent, appUrl: string): boolean {
  return (
    senderFrame !== null && senderFrame === sender.mainFrame && isAppUrl(senderFrame.url, appUrl)
  )
}
