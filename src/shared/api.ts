import type { ChangePasswordInput, SessionUser, SignInInput } from './contracts/auth.contract'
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
  auth: {
    signIn: (input: SignInInput) => Promise<Envelope<SessionUser>>
    getSession: () => Promise<Envelope<SessionUser | null>>
    signOut: () => Promise<Envelope<void>>
    changePassword: (input: ChangePasswordInput) => Promise<Envelope<void>>
  }
  system: {
    health: () => Promise<Envelope<SystemHealth>>
  }
}
