type AppRuntime = {
  platform: string
  versions: {
    chrome: string
    electron: string
    node: string
  }
}

export type PreloadApi = {
  runtime: AppRuntime
}
