import type { ChangePasswordInput, SessionUser, SignInInput } from './contracts/auth.contract'
import type {
  ClientDetail,
  ClientIdInput,
  ClientSummary,
  CreateClientInput,
  ListClientsInput,
  UpdateClientInput
} from './contracts/clients.contract'
import type { Envelope, Paginated } from './contracts/common.contract'
import type {
  CreateProjectInput,
  ListProjectsInput,
  ProjectDetail,
  ProjectIdInput,
  ProjectSummary,
  UpdateProjectInput
} from './contracts/projects.contract'
import type {
  CreateRoleInput,
  ListRolesInput,
  RoleDetail,
  RoleIdInput,
  RoleSummary,
  UpdateRoleInput
} from './contracts/roles.contract'
import type { SystemHealth } from './contracts/system.contract'
import type {
  CreateUserInput,
  ListUsersInput,
  ResetPasswordInput,
  UpdateUserInput,
  UserDetail,
  UserIdInput,
  UserSummary
} from './contracts/users.contract'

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
  users: {
    list: (input: ListUsersInput) => Promise<Envelope<Paginated<UserSummary>>>
    get: (input: UserIdInput) => Promise<Envelope<UserDetail>>
    create: (input: CreateUserInput) => Promise<Envelope<UserDetail>>
    update: (input: UpdateUserInput) => Promise<Envelope<UserDetail>>
    deactivate: (input: UserIdInput) => Promise<Envelope<void>>
    reactivate: (input: UserIdInput) => Promise<Envelope<void>>
    resetPassword: (input: ResetPasswordInput) => Promise<Envelope<void>>
  }
  roles: {
    list: (input: ListRolesInput) => Promise<Envelope<Paginated<RoleSummary>>>
    get: (input: RoleIdInput) => Promise<Envelope<RoleDetail>>
    create: (input: CreateRoleInput) => Promise<Envelope<RoleDetail>>
    update: (input: UpdateRoleInput) => Promise<Envelope<RoleDetail>>
    delete: (input: RoleIdInput) => Promise<Envelope<void>>
  }
  clients: {
    list: (input: ListClientsInput) => Promise<Envelope<Paginated<ClientSummary>>>
    get: (input: ClientIdInput) => Promise<Envelope<ClientDetail>>
    create: (input: CreateClientInput) => Promise<Envelope<ClientDetail>>
    update: (input: UpdateClientInput) => Promise<Envelope<ClientDetail>>
    delete: (input: ClientIdInput) => Promise<Envelope<void>>
  }
  projects: {
    list: (input: ListProjectsInput) => Promise<Envelope<Paginated<ProjectSummary>>>
    get: (input: ProjectIdInput) => Promise<Envelope<ProjectDetail>>
    create: (input: CreateProjectInput) => Promise<Envelope<ProjectDetail>>
    update: (input: UpdateProjectInput) => Promise<Envelope<ProjectDetail>>
    delete: (input: ProjectIdInput) => Promise<Envelope<void>>
  }
  system: {
    health: () => Promise<Envelope<SystemHealth>>
  }
}
