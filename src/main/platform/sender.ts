// Whether a frame URL belongs to the app: the packaged entry file, or the dev
// server origin when `entryUrl` is http.
export function isAppUrl(url: string, entryUrl: string): boolean {
  try {
    const actual = new URL(url)
    const entry = new URL(entryUrl)

    if (actual.protocol !== entry.protocol || actual.host !== entry.host) {
      return false
    }

    return (
      entry.protocol !== 'file:' ||
      decodeURIComponent(actual.pathname) === decodeURIComponent(entry.pathname)
    )
  } catch {
    return false
  }
}

type Frame = { url: string }

// IPC is only accepted from the window's top frame while it shows the app.
export function isAppFrame(senderFrame: Frame | null, mainFrame: Frame, entryUrl: string): boolean {
  return senderFrame !== null && senderFrame === mainFrame && isAppUrl(senderFrame.url, entryUrl)
}
