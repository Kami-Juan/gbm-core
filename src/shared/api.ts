import type { Envelope } from './contracts/common.contract'
import type { SystemHealth } from './contracts/system.contract'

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
  system: {
    health: () => Promise<Envelope<SystemHealth>>
  }
}
