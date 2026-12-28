# Diseño técnico — Backend GBM Core

**Estado:** propuesto
**Fecha:** 2026-11-27
**Alcance:** proceso main + contratos compartidos. El renderer queda fuera; se define solo el contrato que consumirá.

---

## 1. Objetivo y alcance

Construir desde cero el backend de GBM Core con cuatro capacidades:

1. Autenticación local con username y contraseña.
2. Gestión de usuarios por parte de un único admin semilla.
3. CRUD de roles con permisos de negocio.
4. CRUD de clientes y proyectos.

**Fuera de alcance:** auto-registro, recuperación por email, MFA, multi-tenant, auditoría genérica, restauración de archivados, frontend, y todos los módulos del legacy que no sean clientes/proyectos (conceptos, estimaciones, spans, etc.). La arquitectura debe permitir agregarlos después sin reescribir la base.

### Decisiones cerradas

- Login con **username + contraseña**. Sin email visible. better-auth exige un email único; se usa `<username>@gbm.com` como valor sintético interno y nunca se expone.
- better-auth corre **en proceso** dentro del main. Sin servidor HTTP, sin deep links, sin `@better-auth/electron`.
- Un solo **admin semilla**. Solo el seed puede crear o reemplazar un admin.
- **Un rol por usuario**. Permisos definidos en código; roles en base de datos.
- Todos los CRUDs tienen listar, buscar, paginar y ordenar asc/desc.
- PostgreSQL 16 en Docker Compose. Migraciones y seed explícitos; nada automático al arrancar.
- Sin framework de DI, sin CQRS, sin event bus, sin microservicios.

---

## 2. Stack

| Pieza              | Versión        | Nota                                             |
| ------------------ | -------------- | ------------------------------------------------ |
| Node.js            | >= 22.12       | local: 22.16                                     |
| electron-vite      | 6.0.0          | Vite 8 / Rolldown                                |
| Vite               | 8.4.x          |                                                  |
| Electron           | 45.5.x         |                                                  |
| TypeScript         | 5.9.x          | `strict: true`                                   |
| better-auth        | 1.7.28         | solo main                                        |
| Drizzle ORM        | 0.45.x         |                                                  |
| drizzle-kit        | 0.31.x         | migraciones                                      |
| Zod                | 4.x            | contratos                                        |
| uuidv7             | última estable | IDs ordenables                                   |
| pino / pino-pretty | 10.x / 13.x    | logs                                             |
| ESLint / Prettier  | 9.x / 3.x      | lint y formato; import sorting y unused imports  |
| knip               | última estable | detecta archivos, exports y dependencias sin uso |
| PostgreSQL         | 16-alpine      | Docker                                           |
| Vitest             | 5.x            | unit + integración; compatible con Vite 8        |

React, Tailwind y shadcn se instalan en el ticket de foundations; las pantallas y la navegación quedan para la sesión de frontend.

---

## 3. Estructura del repositorio

```txt
src/
  main/
    index.ts                     # bootstrap de Electron
    app/
      bootstrap.ts               # env, DB, auth, IPC, ventana
      window.ts                  # BrowserWindow + CSP
    db/
      client.ts                  # pool + drizzle
      schema/
        auth.schema.ts           # generado por better-auth + campos propios
        rbac.schema.ts           # role, role_permission
        client.schema.ts
        project.schema.ts
        index.ts
      migrations/
      seed/
        seed.ts
        seed.data.ts
    platform/
      procedure.ts               # pipeline input → auth → permiso → handler
      router.ts                  # registro de procedimientos
      ipc.ts                     # un handler IPC por canal
      errors.ts                  # AppError + envelope
      pagination.ts              # listQuery, buildOrderBy, paginate
      ids.ts                     # uuidv7
      transaction.ts             # withTransaction
      logger.ts                    # pino
      redaction.ts                 # qué se puede escribir en logs, consola y diálogos
      sender.ts                  # validación del frame IPC
      session-store.ts           # token cifrado con safeStorage
    auth/
      auth.ts                    # better-auth
      auth.helpers.ts            # authHeaders(token), resolveSession
      auth.queries.ts            # lectura de rol y permisos
      auth.logger.ts             # errores de better-auth a pino, sin parámetros
      auth.guard.ts              # requireAuth, requireSeededAdmin
      auth.procedures.ts
    modules/
      system/
        system.procedures.ts     # system:health
      users/
        users.repository.ts
        users.service.ts
        users.queries.ts         # lecturas con join a role
        users.procedures.ts
      roles/
        roles.repository.ts
        roles.service.ts
        roles.queries.ts
        roles.procedures.ts
      clients/
        clients.repository.ts
        clients.service.ts
        clients.queries.ts       # chequeo read-only de proyectos
        clients.procedures.ts
      projects/
        projects.repository.ts
        projects.service.ts
        projects.queries.ts      # join read-only a client
        projects.procedures.ts
      index.ts                   # composition root
  shared/
    contracts/
      auth.contract.ts
      users.contract.ts
      roles.contract.ts
      clients.contract.ts
      projects.contract.ts
      common.contract.ts         # envelope, paginación, listQuery
    permissions.ts               # catálogo de permisos
    errors.ts                    # tipos de error compartidos
  preload/
    index.ts                     # bridge tipado
    index.d.ts                   # Window.api
  renderer/                      # diferido
```

Regla: `shared/` no importa Drizzle, Electron ni código de `main/`. `preload/` no importa runtime de `main/`, solo tipos.

---

## 4. Arquitectura

### 4.1 Vertical slice por módulo

Cada módulo tiene cuatro piezas:

- **contract**: schemas Zod de entrada/salida y tipos DTO en `shared/contracts`.
- **repository**: acceso a sus tablas; recibe un `tx` opcional.
- **service**: reglas de negocio; no conoce IPC ni Zod.
- **procedures**: registro de canales IPC; valida, autoriza y delega.

No hay `BaseController`, `BaseUseCase`, `Either` ni un archivo por operación. Los errores se lanzan como `AppError` y se mapean una sola vez en el borde IPC.

### 4.2 Pipeline de procedimientos

```ts
export const clientsList = procedure('clients:list')
  .input(listClientsQuery)
  .use(requireAuth)
  .use(requirePermission('clients:read'))
  .handler(async ({ input, ctx }) => clientsService.list(input, ctx))
```

Orden fijo:

1. `input.parse` con Zod. Error → `validation_error`.
2. `requireAuth`: resuelve el token guardado, valida sesión y carga rol/permisos en `ctx`.
3. `requirePermission` o `requireSeededAdmin`.
4. `handler`.
5. El wrapper captura `AppError`, errores desconocidos y devuelve el envelope.

### 4.3 Composition root

`main/modules/index.ts` construye repositorios y servicios en orden de dependencia y devuelve el array de procedimientos. No hay contenedor de DI. Agregar un módulo es agregar una entrada al array.

### 4.4 Propiedad de datos y lecturas cruzadas

- Un módulo **escribe solo sus tablas**.
- Una lectura de un registro de otro módulo pasa por el servicio dueño.
- Para listas, detalles con join o chequeos de existencia se permite un `*.queries.ts` de **solo lectura** en el módulo consumidor. Nunca escribe.
- Ejemplos: `projects.queries.ts` une `project` con `client`; `clients.queries.ts` cuenta proyectos activos para bloquear el archivado.
- Nada de `import` de repositorios ajenos.

### 4.5 Transacciones

`withTransaction(async (tx) => ...)` en `platform/transaction.ts`. Los repositorios aceptan `tx?: DbClient` y usan `tx ?? db`. El módulo dueño del agregado orquesta; los módulos futuros (estimaciones) reutilizan el mismo patrón.

### 4.6 Errores

Un solo tipo, mapeado en el borde:

```ts
class AppError extends Error {
  code:
    'validation_error' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'internal_error'
  status: number
  reason?: string
  details?: unknown
}
```

- `reason` es específico y estable: `duplicate_username`, `username_reserved`, `role_in_use`, `duplicate_role_name`, `duplicate_client_name`, `role_name_reserved`, `system_role_protected`, `client_has_projects`, `invalid_status_transition`, `seeded_admin_protected`, `password_change_required`, `invalid_credentials`, `unknown_channel`, `untrusted_sender`.
- `message` es texto para el usuario (español).
- Los errores de Postgres nunca se exponen; se loguean con `requestId`.
- `validation_error` devuelve `details: { fields: Record<string, string[]> }`.

### 4.7 IPC y preload

- Un canal por procedimiento: `auth:sign-in`, `users:list`, `clients:create`, etc.
- El main valida que el frame emisor sea la ventana de la app (`sender.ts`).
- El preload expone un único `window.api` con métodos tipados. No expone `ipcRenderer` ni el token.
- El renderer nunca llama `ipcRenderer.invoke` directamente.

---

## 5. Autenticación

### 5.1 Configuración de better-auth

- `emailAndPassword.enabled = true`.
- Plugin `username`: `minUsernameLength: 3`, `maxUsernameLength: 30`, `displayUsername: false`, validador `^[a-z0-9._]+$`.
- Plugin `admin`: `adminRoles: ['admin']`, `defaultRole: 'user'`. Sin `ac`/roles estáticos; el RBAC de negocio es propio.
- Plugin `bearer`: permite validar la sesión con `Authorization: Bearer <token>` sin cookies.
- `user.additionalFields`:
  - `roleId`: string, requerido.
  - `mustChangePassword`: boolean, requerido, default `false`.
- `session`: `expiresIn: 7 días`, `updateAge: 1 día` (renovación deslizante).
- `advanced.database.generateId = () => uuidv7()`.
- `advanced.useSecureCookies = false` (no hay HTTP).
- `baseURL` simbólico (`http://localhost`) y sin `trustedOrigins`; no hay listener.
- `logger` de better-auth silenciado; los errores van a pino.

### 5.2 Email sintético

better-auth exige un email único. Se genera una sola vez:

```txt
email = `${username}@gbm.com`
```

- Nunca se muestra en UI, contratos ni logs.
- No se actualiza si el admin cambia el username; es solo un detalle interno de better-auth.
- La reserva de usernames vive en `username_history` (ver 7.2), no en el email.
- No hay mailer configurado. **Nunca** habilitar envío de correos con este dominio sin migrar antes a un `contactEmail` real.

### 5.3 Sesión

- `auth.api.signInUsername` devuelve `{ token, user }`.
- El main guarda el token cifrado con `safeStorage` en `app.getPath('userData')/auth.session`.
- Si `safeStorage.isAsyncEncryptionAvailable()` resuelve false (API asíncrona; la síncrona está deprecada), el token vive solo en memoria y la sesión no sobrevive al reinicio. Se loguea un warning.
- En Linux sin llavero la API responde que sí puede cifrar, pero usa una clave fija de Chromium (prefijo `v10`): se trata igual que sin cifrado.
- Al arrancar: descifrar, llamar `auth.api.getSession({ headers: authHeaders(token) })`, y limpiar si expiró o es inválida.
- Al cerrar sesión: `auth.api.signOut`, borrar archivo y memoria.
- El renderer solo recibe `SessionUser`; nunca el token.

### 5.4 `SessionUser`

```ts
type SessionUser = {
  id: string
  username: string
  name: string
  isAdmin: boolean
  role: { id: string; name: string; isSystem: boolean }
  permissions: Permission[]
  mustChangePassword: boolean
}
```

`isAdmin` es true solo para la combinación `user.role === 'admin'` + rol de dominio `isSystem`.

### 5.5 Flujos

**Login**

1. `auth:sign-in { username, password }`.
2. `auth.api.signInUsername`.
3. Guardar token; cargar rol y permisos; devolver `SessionUser`.
4. Si `mustChangePassword`, el renderer muestra el cambio obligatorio.

**Cambio obligatorio**

- El guard `mustChangePassword` bloquea todo excepto `auth:get-session`, `auth:change-password` y `auth:sign-out`.
- `auth:change-password { currentPassword, newPassword }` usa `auth.api.changePassword` con `revokeOtherSessions: true`.
- Al éxito: `mustChangePassword = false`, se conserva la sesión actual.

**Reset por admin**

1. `users:reset-password { id, newPassword }`.
2. Prohibido sobre el propio admin.
3. `auth.api.setUserPassword` con la sesión del admin.
4. `auth.api.revokeUserSessions` del usuario objetivo.
5. `mustChangePassword = true`.

**Desactivar / reactivar**

- Desactivar: `auth.api.banUser` con motivo `Deactivated by admin`. Revoca sesiones. Prohibido sobre uno mismo.
- Reactivar: `auth.api.unbanUser`.
- `isActive` en DTOs = `!user.banned`.
- Un usuario desactivado no puede iniciar sesión.

**Crear usuario**

- El admin define username, nombre, contraseña y rol.
- Se crea con `mustChangePassword = true`.
- Rol de better-auth `user`; rol de dominio = rol elegido (nunca system).

### 5.6 Seed y recuperación del admin

El seed es la única vía para crear un admin.

```bash
npm run db:seed
npm run db:seed -- --reset-admin-password
```

- `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`.
- Si ya existe un admin y no hay flag: no hace nada y sale con éxito.
- `--reset-admin-password`: actualiza la contraseña del admin existente, desbanea, limpia `mustChangePassword` y revoca sus sesiones. Usa el adapter interno de better-auth (`auth.$context.internalAdapter.updatePassword`) porque no hay sesión de admin previa. Es la única grieta deliberada; se cubre con test y versión pinneada.
- Si el username del seed ya existe como usuario no-admin o está reservado en `username_history`: falla con mensaje claro; no promueve silenciosamente.

---

## 6. Autorización

### 6.1 Modelo

- **Un rol por usuario**: `user.roleId`.
- **Permisos en código**: `shared/permissions.ts`.
- **Roles en DB**: `role` + `role_permission` (`permission_key` texto).
- Al guardar un rol, el backend rechaza claves que no existan en el catálogo.
- El **Admin Role** es system, no editable, no asignable y omite los chequeos.
- Gestión de usuarios y roles: solo `requireSeededAdmin`. No se delega.
- Roles de negocio: solo permisos de negocio.

### 6.2 Catálogo inicial

```ts
export const PERMISSIONS = [
  'clients:read',
  'clients:create',
  'clients:update',
  'clients:delete',
  'projects:read',
  'projects:create',
  'projects:update',
  'projects:delete'
] as const

export type Permission = (typeof PERMISSIONS)[number]
```

`delete` significa archivar. Los módulos futuros agregan sus claves aquí.

### 6.3 Roles del seed

| Rol   | isSystem | Permisos                        | Editable |
| ----- | -------- | ------------------------------- | -------- |
| Admin | true     | todos (bypass)                  | no       |
| User  | false    | `clients:read`, `projects:read` | sí       |

### 6.4 Guards

- `requireAuth`: sesión válida; carga rol y permisos.
- `requireSeededAdmin`: además, `user.role === 'admin'` y rol system.
- `requirePermission(permission)`: el rol del usuario contiene la clave o es system.
- `mustChangePassword`: se evalúa antes de los permisos.

### 6.5 Reglas de roles

- Nombre único case-insensitive; `Admin` reservado.
- No se puede editar ni borrar un rol system.
- No se puede asignar un rol system a un usuario.
- Borrar un rol asignado a usuarios → `conflict` `role_in_use`.
- Los cambios de permisos aplican en la siguiente llamada del usuario afectado.

---

## 7. Modelo de datos

### 7.1 Convenciones

- IDs `text` con UUIDv7 generado en la app (`uuidv7()`). Se usa `text` en todas las tablas para que las FKs contra `user.id` de better-auth coincidan.
- `timestamptz` para timestamps; `date` para fechas de proyecto.
- DB en `snake_case`; TS en `camelCase`.
- `created_at` / `updated_at` en todas las tablas.
- Soft delete con `deleted_at` solo en `client` y `project`.
- Unicidad case-insensitive con índice sobre `lower(...)`.
- Sin `user_role`: un rol por usuario.

### 7.2 Tablas de autenticación

Generadas con el CLI de better-auth y ajustadas a mano.

**user**

| Columna              | Tipo        | Reglas                                             |
| -------------------- | ----------- | -------------------------------------------------- |
| id                   | text        | PK, uuidv7                                         |
| name                 | text        | not null, 2-80                                     |
| email                | text        | not null, unique; sintético `<username>@gbm.com`   |
| email_verified       | boolean     | not null, default false                            |
| image                | text        | null, sin uso                                      |
| username             | text        | not null, unique, lowercase, 3-30                  |
| role                 | text        | not null, default `user`; solo el seed usa `admin` |
| banned               | boolean     | not null, default false                            |
| ban_reason           | text        | null                                               |
| ban_expires          | timestamptz | null                                               |
| must_change_password | boolean     | not null, default false                            |
| role_id              | text        | not null, FK `role(id)` on delete restrict         |
| created_at           | timestamptz | not null                                           |
| updated_at           | timestamptz | not null                                           |

Restricción: `CHECK (username = lower(username))`.

**session**, **account**, **verification**: esquema estándar de better-auth. `account.password` guarda el hash; nunca se toca desde la app.

`displayUsername` se desactiva en el plugin, así que no existe columna.

**username_history**

| Columna    | Tipo        | Reglas                                    |
| ---------- | ----------- | ----------------------------------------- |
| id         | text        | PK, uuidv7                                |
| user_id    | text        | not null, FK `user(id)` on delete cascade |
| username   | text        | not null, lowercase, 3-30                 |
| created_at | timestamptz | not null                                  |

Índice único: `lower(username)`. Índice: `user_id`.

Se inserta una fila al crear el usuario y otra cada vez que el admin cambia el username. Es la fuente de verdad para “username nunca reutilizado”; `user.username` sigue siendo el valor de login actual.

### 7.3 RBAC

**role**

| Columna     | Tipo        | Reglas                  |
| ----------- | ----------- | ----------------------- |
| id          | text        | PK, uuidv7              |
| name        | text        | not null, 2-40          |
| description | text        | null, max 200           |
| is_system   | boolean     | not null, default false |
| created_at  | timestamptz | not null                |
| updated_at  | timestamptz | not null                |

Índice único: `lower(name)`.

**role_permission**

| Columna        | Tipo | Reglas                          |
| -------------- | ---- | ------------------------------- |
| role_id        | text | FK `role(id)` on delete cascade |
| permission_key | text | not null                        |

PK compuesta `(role_id, permission_key)`. Sin FK a catálogo; la validación vive en el servicio.

### 7.4 Cliente

**client**

| Columna       | Tipo        | Reglas             |
| ------------- | ----------- | ------------------ |
| id            | text        | PK, uuidv7         |
| name          | text        | not null, 1-120    |
| contact_name  | text        | null, max 120      |
| contact_email | text        | null, email válido |
| contact_phone | text        | null, max 30       |
| notes         | text        | null, max 1000     |
| created_at    | timestamptz | not null           |
| updated_at    | timestamptz | not null           |
| deleted_at    | timestamptz | null               |

Índice único parcial: `lower(name)` donde `deleted_at IS NULL`.
Índice: `deleted_at`.

### 7.5 Proyecto

**project**

| Columna     | Tipo           | Reglas                                       |
| ----------- | -------------- | -------------------------------------------- |
| id          | text           | PK, uuidv7                                   |
| name        | text           | not null, 1-160                              |
| client_id   | text           | not null, FK `client(id)` on delete restrict |
| address     | text           | not null, 1-240                              |
| description | text           | null, max 2000                               |
| status      | project_status | not null, default `draft`                    |
| start_date  | date           | null                                         |
| end_date    | date           | null                                         |
| created_by  | text           | not null, FK `user(id)` on delete restrict   |
| created_at  | timestamptz    | not null                                     |
| updated_at  | timestamptz    | not null                                     |
| deleted_at  | timestamptz    | null                                         |

Enum `project_status`: `draft`, `active`, `on_hold`, `completed`, `cancelled`.

Restricción: `end_date IS NULL OR start_date IS NULL OR end_date >= start_date`.

Índices: `client_id`, `status`, `created_by`, `deleted_at`.

### 7.6 ER

```mermaid
erDiagram
  user ||--o{ session : has
  user ||--o{ account : has
  user ||--o{ username_history : reserves
  role ||--o{ user : assigned
  role ||--o{ role_permission : grants
  client ||--o{ project : commissions
  user ||--o{ project : creates
```

### 7.7 Borrado

- **Cliente**: soft delete. Bloqueado si tiene proyectos no borrados (`client_has_projects`).
- **Proyecto**: soft delete. Permitido; los módulos futuros agregarán sus propias guardas cuando existan.
- **Rol**: hard delete solo si no tiene usuarios.
- **Usuario**: nunca se borra; se desactiva.
- **Restaurar**: no hay UI en v1. Se puede agregar un filtro de archivados después.

---

## 8. Contrato IPC

### 8.1 Envelope

```ts
type Ok<T> = { ok: true; data: T }
type Err = {
  ok: false
  error: {
    code:
      | 'validation_error'
      | 'unauthorized'
      | 'forbidden'
      | 'not_found'
      | 'conflict'
      | 'internal_error'
    reason?: string
    message: string
    details?: unknown
    requestId?: string
  }
}
type Envelope<T> = Ok<T> | Err
```

### 8.2 Listas

```ts
type ListQuery<TSort extends string> = {
  page?: number // 1..n, default 1
  pageSize?: number // 1..100, default 20
  search?: string // max 100
  sortBy?: TSort
  sortDirection?: 'asc' | 'desc'
}

type Paginated<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}
```

- `sortBy` siempre whitelist; nunca se interpola input en SQL.
- Tiebreaker por `id` en la misma dirección.
- El collation del contenedor ordena por bytes; `clients` y `projects` ordenan sus textos con `und-x-icu` (ignora mayúsculas y acentos al ordenar).
- `search` usa `ILIKE` con `%`, `_` y `\` escapados.
- `count` e `items` se ejecutan en paralelo.

### 8.3 Búsqueda y orden por módulo

| Módulo   | Busca en                                      | Ordena por                         | Default        |
| -------- | --------------------------------------------- | ---------------------------------- | -------------- |
| users    | name, username                                | name, username, createdAt          | name asc       |
| roles    | name, description                             | name, createdAt                    | name asc       |
| clients  | name, contactName, contactEmail, contactPhone | name, contactName, createdAt       | name asc       |
| projects | name, address, description                    | name, status, startDate, createdAt | createdAt desc |

Filtros adicionales: `users.isActive`, `users.roleId`, `projects.clientId`, `projects.status`.

### 8.4 Fechas

- Timestamps en DTOs: ISO 8601 UTC (`2026-11-27T18:00:00.000Z`).
- Fechas de proyecto: `YYYY-MM-DD`.

### 8.5 DTOs

```ts
type UserSummary = {
  id: string
  username: string
  name: string
  role: { id: string; name: string; isSystem: boolean }
  isActive: boolean
  createdAt: string
}

type UserDetail = UserSummary & {
  roleId: string
  mustChangePassword: boolean
  updatedAt: string
}

type RoleSummary = {
  id: string
  name: string
  description: string | null
  isSystem: boolean
  permissionCount: number
  userCount: number
  createdAt: string
}

type RoleDetail = RoleSummary & {
  permissions: Permission[]
  updatedAt: string
}

type ClientSummary = {
  id: string
  name: string
  contactName: string | null
  contactEmail: string | null
  contactPhone: string | null
  createdAt: string
  updatedAt: string
}

type ClientDetail = ClientSummary & {
  notes: string | null
}

type ProjectSummary = {
  id: string
  name: string
  client: { id: string; name: string }
  status: ProjectStatus
  startDate: string | null
  endDate: string | null
  createdAt: string
}

type ProjectDetail = ProjectSummary & {
  address: string
  description: string | null
  createdBy: { id: string; name: string }
  updatedAt: string
}

type ProjectStatus = 'draft' | 'active' | 'on_hold' | 'completed' | 'cancelled'
```

Los DTOs no incluyen `email`, `role` de better-auth, `banned`, hashes ni tokens.

---

## 9. Procedimientos

### 9.1 Auth

| Canal                  | Guard    | Input                              | Output                |
| ---------------------- | -------- | ---------------------------------- | --------------------- |
| `auth:sign-in`         | público  | `{ username, password }`           | `SessionUser`         |
| `auth:get-session`     | opcional | —                                  | `SessionUser \| null` |
| `auth:sign-out`        | auth     | —                                  | `void`                |
| `auth:change-password` | auth     | `{ currentPassword, newPassword }` | `void`                |

### 9.2 Usuarios (solo admin)

| Canal                  | Input                                  | Output                   |
| ---------------------- | -------------------------------------- | ------------------------ |
| `users:list`           | `ListUsersQuery`                       | `Paginated<UserSummary>` |
| `users:get`            | `{ id }`                               | `UserDetail`             |
| `users:create`         | `{ username, name, password, roleId }` | `UserDetail`             |
| `users:update`         | `{ id, username?, name?, roleId? }`    | `UserDetail`             |
| `users:deactivate`     | `{ id }`                               | `void`                   |
| `users:reactivate`     | `{ id }`                               | `void`                   |
| `users:reset-password` | `{ id, newPassword }`                  | `void`                   |

Reglas:

- No desactivar ni resetear al propio admin.
- No cambiar el rol del admin semilla.
- `roleId` debe ser un rol no system.
- Cambiar username revalida disponibilidad contra `username_history`; el email sintético no cambia.
- Crear/resetear marca `mustChangePassword = true`.

### 9.3 Roles (solo admin)

| Canal          | Input                                       | Output                   |
| -------------- | ------------------------------------------- | ------------------------ |
| `roles:list`   | `ListRolesQuery`                            | `Paginated<RoleSummary>` |
| `roles:get`    | `{ id }`                                    | `RoleDetail`             |
| `roles:create` | `{ name, description?, permissions }`       | `RoleDetail`             |
| `roles:update` | `{ id, name?, description?, permissions? }` | `RoleDetail`             |
| `roles:delete` | `{ id }`                                    | `void`                   |

Reglas:

- Claves de permiso validadas contra `PERMISSIONS`.
- Rol system inmutable; su `permissions` se devuelve como el catálogo completo y no se persiste en `role_permission`.
- Nombre único; `Admin` reservado.
- Borrar solo si no hay usuarios asignados.

### 9.4 Clientes

| Canal            | Guard            | Input               | Output                     |
| ---------------- | ---------------- | ------------------- | -------------------------- |
| `clients:list`   | `clients:read`   | `ListClientsQuery`  | `Paginated<ClientSummary>` |
| `clients:get`    | `clients:read`   | `{ id }`            | `ClientDetail`             |
| `clients:create` | `clients:create` | `CreateClientInput` | `ClientDetail`             |
| `clients:update` | `clients:update` | `UpdateClientInput` | `ClientDetail`             |
| `clients:delete` | `clients:delete` | `{ id }`            | `void`                     |

Reglas:

- Nombre único case-insensitive entre no borrados.
- `delete` es archivar; bloquea si hay proyectos no archivados.

### 9.5 Proyectos

| Canal             | Guard             | Input                | Output                      |
| ----------------- | ----------------- | -------------------- | --------------------------- |
| `projects:list`   | `projects:read`   | `ListProjectsQuery`  | `Paginated<ProjectSummary>` |
| `projects:get`    | `projects:read`   | `{ id }`             | `ProjectDetail`             |
| `projects:create` | `projects:create` | `CreateProjectInput` | `ProjectDetail`             |
| `projects:update` | `projects:update` | `UpdateProjectInput` | `ProjectDetail`             |
| `projects:delete` | `projects:delete` | `{ id }`             | `void`                      |

Reglas:

- Cliente existente y no archivado; cambiar `clientId` lo revalida.
- `status` inicial `draft` o `active`; default `draft`.
- Transiciones válidas:
  - `draft → active | cancelled`
  - `active → on_hold | completed | cancelled`
  - `on_hold → active | cancelled`
  - `completed` y `cancelled` terminales
- Mismo estado = no-op.
- `endDate >= startDate` si ambas existen.
- `delete` es archivar; no borra dependencias futuras.

---

## 10. Validaciones

| Campo                       | Regla                                                                                    |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| username                    | `^[a-z0-9._]{3,30}$`, único, no reservado (`admin`, `root`, `system`, `seed`, `support`) |
| name (user)                 | 2-80, requerido                                                                          |
| password                    | 8-128                                                                                    |
| role.name                   | 2-40, único case-insensitive, `Admin` reservado                                          |
| role.description            | max 200                                                                                  |
| permissions                 | array único, subset de `PERMISSIONS`                                                     |
| client.name                 | 1-120, único case-insensitive entre activos                                              |
| client.contactName          | max 120                                                                                  |
| client.contactEmail         | email válido o null                                                                      |
| client.contactPhone         | max 30                                                                                   |
| client.notes                | max 1000                                                                                 |
| project.name                | 1-160                                                                                    |
| project.address             | 1-240                                                                                    |
| project.description         | max 2000                                                                                 |
| project.startDate / endDate | `YYYY-MM-DD`; end >= start                                                               |
| project.status              | enum                                                                                     |
| list.page                   | >= 1                                                                                     |
| list.pageSize               | 1-100                                                                                    |
| list.search                 | max 100                                                                                  |

Al cambiar la propia contraseña, la nueva debe ser distinta de la actual.

Todos los inputs usan Zod `.strict()`; los updates exigen al menos un campo.

---

## 11. Seed

### 11.1 Variables

```env
DATABASE_URL=postgresql://gbm:gbm@127.0.0.1:5433/gbm_core
BETTER_AUTH_SECRET=<32+ chars>
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=<8+ chars>
SEED_ADMIN_NAME=Administrador
LOG_LEVEL=info
```

No hay `AUTH_HTTP_PORT`, `AUTH_BASE_URL` ni `AUTH_CLIENT_ID`.

### 11.2 Pasos

1. Verificar migraciones aplicadas; si faltan, fallar con instrucción.
2. Si el username del seed pertenece a un no-admin o está reservado en `username_history` por otro usuario: fallar con mensaje claro.
3. Buscar usuario con `role = 'admin'`.
   - Existe y sin flag: no-op.
   - Existe y `--reset-admin-password`: actualizar hash, desbanear, limpiar `mustChangePassword` y revocar sus sesiones.
   - No existe: crear el Admin Role (`isSystem = true`) si falta; crear el rol `User` con `clients:read` y `projects:read` si falta, sin sobrescribir permisos; crear el admin vía `auth.api.createUser` (sin headers, con `role='admin'` y `data: { username, roleId, mustChangePassword: false }`); insertar el username en `username_history`.

Todo corre en una transacción. Los roles se siembran una sola vez, junto con el admin, para que un rol `User` renombrado o borrado no reaparezca.

### 11.3 Idempotencia

- Ejecutar dos veces sin flags no cambia nada.
- `--reset-admin-password` es la única acción destructiva y es explícita.
- El seed nunca corre al arrancar la app.

---

## 12. Migraciones y arranque

- `npm run db:generate` → `drizzle-kit generate`.
- `npm run db:migrate` → `drizzle-kit migrate`.
- `npm run db:seed` → seed.
- `npm run db:up` / `db:down` → Docker Compose solo para Postgres.
- La app **no** migra ni seedea sola.
- Al arrancar:
  1. Validar env con Zod.
  2. Conectar a Postgres.
  3. Verificar que existan `role`, `client` y `project`; si no, `dialog.showErrorBox` con “Ejecuta npm run db:migrate”.
  4. Verificar que exista un admin; si no, “Ejecuta npm run db:seed”.
  5. Inicializar auth, IPC y ventana.
- `docker-compose.yml`: solo el servicio `postgres` con healthcheck y volumen nombrado. Sin servicio de app.
- La base de tests (`gbm_core_test`) se crea con un script contra el mismo contenedor; no hay un segundo servicio.

---

## 13. Testing

### 13.1 Seams

Los tests afirman comportamiento observable. Sin mocks de Drizzle ni repositorios fake, y sin afirmar llamadas entre servicios.

- **Router de procedimientos** (principal): se invoca directamente (sin IPC) contra `gbm_core_test`.
- **CLI del seed**: se ejecuta contra la misma base.
- `safeStorage` queda detrás de `SessionStore`; los tests le inyectan un cifrado falso y un directorio temporal.
- La validación del emisor IPC se prueba sin Electron.

### 13.2 Casos

- Migraciones una vez; truncate entre tests. La excepción es `acceptance.test.ts`: borra los esquemas para migrar desde cero y sus pasos comparten estado.
- Flujos: seed admin, login, cambio obligatorio, reset, desactivar/reactivar, CRUD de roles, clientes y proyectos.
- Guards: admin bypass, permiso faltante, `mustChangePassword`.
- Validación de claves de permiso, transiciones de estado, paginación y orden (whitelist, tiebreaker).
- Borrado bloqueado (cliente con proyectos, rol en uso).
- El token nunca aparece en respuestas.

### 13.3 Herramientas

- Vitest proyecto `main`.
- `scripts/test-db.ts` crea la base si no existe.
- Sin tests de renderer en esta fase.

---

## 14. Escalabilidad a 10+ módulos

Checklist para agregar un módulo:

1. Agregar tablas y migración.
2. Agregar claves en `shared/permissions.ts`.
3. Agregar `*.contract.ts` con Zod y tipos.
4. Agregar repository, service y `*.queries.ts` si hay joins.
5. Agregar `*.procedures.ts`.
6. Registrar el módulo en `main/modules/index.ts`.
7. Tests a través del router (§13.1).

Lo que sostiene la escala:

- Registro por módulo; no hay router central que editar.
- Propiedad de datos clara; lecturas cruzadas read-only.
- `withTransaction` para agregados multi-tabla.
- Contratos de lista homogéneos.
- Sin DI container: el composition root explícito es suficiente para 10-15 módulos.
- Si un módulo necesita archivos o jobs, se agrega `platform/storage` o `platform/jobs` en ese momento, sin tocar los demás.

El factory `crudProcedures` se extrae después del tercer módulo, no antes.

---

## 15. Riesgos y decisiones diferidas

### Riesgos

- **Email sintético `@gbm.com`**: es un dominio real. No habilitar mailer con estas direcciones.
- **Adapter interno en el reset del admin**: única dependencia de API interna de better-auth. Pin de versión + test de integración.
- **safeStorage en Linux**: puede no estar disponible; en ese caso la sesión no persiste. Se avisa en logs.
- **Bearer + admin endpoints**: verificar que `auth.api.*` acepte `Authorization: Bearer` en todos los endpoints usados. Fallback: helper de cookie `better-auth.session_token`.
- **`createUser` + campos custom/username**: verificar que el plugin admin propague `data.username` y `data.roleId`. Fallback: `signUpEmail` + update transaccional con compensación.
- **Sin lockout**: riesgo de fuerza bruta local. Aceptado por ahora; se puede agregar throttle en memoria después.
- **UUIDv7**: dependencia pequeña; sin ella se usa UUIDv4.

### Diferido

- Frontend y navegación por permisos (siguiente sesión de grilling).
- Restaurar clientes/proyectos archivados.
- Auditoría genérica.
- Throttle de login.
- i18n.
- Notificaciones por email.
- Multi-rol.
- Delegar gestión de usuarios/roles.

---

## 16. ADRs

- [0001 — Vertical-slice procedures](../adr/0001-vertical-slice-procedures.md)
- 0002 — In-process better-auth with username-only login
- 0003 — Code-owned permissions, database-owned roles, one seeded admin
