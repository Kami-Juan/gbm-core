# GBM Core

Aplicación de escritorio para la gestión de una firma de arquitectura. El backend corre dentro del proceso `main` de Electron y el renderer consume un contrato tipado.

## Requisitos

- Node.js `>= 22.12`
- Docker con Docker Compose

## Puesta en marcha

```bash
npm install
cp .env.example .env
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

`npm run dev` abre el shell de Electron con React, Tailwind CSS y shadcn/ui. Si PostgreSQL no responde, faltan migraciones o no existe un admin, la aplicación muestra un error y no abre la ventana. También exige `BETTER_AUTH_SECRET`. El inicio de sesión ya está disponible en `window.api.auth`; las pantallas llegan en un ticket posterior. La sesión se guarda cifrada con `safeStorage` en `userData/auth.session`; sin cifrado disponible (en Linux, sin llavero) vive solo en memoria y hay que iniciar sesión de nuevo al reabrir. La verificación por sistema operativo está en `docs/safe-storage-checklist.md`.

`npm run db:seed` crea los roles `Admin` y `User` y el Seeded Admin a partir de `BETTER_AUTH_SECRET` (32+ caracteres) y `SEED_ADMIN_*`. Es idempotente y la aplicación nunca lo ejecuta sola. Para recuperar el acceso del admin con la contraseña de `SEED_ADMIN_PASSWORD`:

```bash
npm run db:seed -- --reset-admin-password
```

`npm test` (y por tanto `npm run check`) necesita PostgreSQL en marcha: crea y migra la base `gbm_core_test`. Para usar otra, define `TEST_DATABASE_URL`; su nombre debe terminar en `_test`.

PostgreSQL se publica en el puerto `5433` por defecto para no chocar con una instalación local en `5432`. El Compose no deriva `DATABASE_URL`; si cambias `POSTGRES_PORT`, actualiza también `DATABASE_URL` en `.env`.

## Scripts

| Script                 | Descripción                                       |
| ---------------------- | ------------------------------------------------- |
| `npm run dev`          | Electron en modo desarrollo con recarga de Vite.  |
| `npm run build`        | Compila main, preload y renderer en `out/`.       |
| `npm run check`        | typecheck + lint + format:check + knip + tests.   |
| `npm run typecheck`    | TypeScript estricto, sin emitir archivos.         |
| `npm run lint`         | ESLint 9 con orden de imports y código sin uso.   |
| `npm run lint:fix`     | ESLint con correcciones automáticas.              |
| `npm run lint:staged`  | ESLint y Prettier solo sobre los archivos staged. |
| `npm run format`       | Prettier sobre todo el repositorio.               |
| `npm run format:check` | Verifica el formato sin escribir.                 |
| `npm run knip`         | Detecta archivos, exports y dependencias sin uso. |
| `npm test`             | Vitest, una sola ejecución.                       |
| `npm run test:watch`   | Vitest en modo watch.                             |
| `npm run db:up`        | Levanta PostgreSQL 16 con Docker Compose.         |
| `npm run db:down`      | Detiene PostgreSQL.                               |
| `npm run db:generate`  | Genera una migración a partir del esquema.        |
| `npm run db:migrate`   | Aplica las migraciones a `DATABASE_URL`.          |
| `npm run db:seed`      | Crea roles y Seeded Admin (explícito).            |

## Estructura

```txt
src/
  main/       proceso principal de Electron
    app/        arranque y ventana
    auth/       better-auth en proceso
    db/         conexión, esquema, migraciones y seed
    platform/   pipeline de procedimientos, errores, IPC, logs
    modules/    un directorio por módulo; index.ts los compone
  preload/    bridge tipado expuesto como window.api
  renderer/   shell React + Tailwind + shadcn/ui
  shared/     tipos compartidos sin runtime de Electron
scripts/      preparación de la base de tests
```

`src/main/acceptance.test.ts` recorre el backend completo desde una base vacía: borra los esquemas de la base de tests, migra, siembra y sigue el ciclo de Users, Roles, Clients y Projects.

Las decisiones de arquitectura están en `docs/adr/` y el vocabulario del dominio en `GLOSSARY.md`.

## Agregar un procedimiento

```ts
procedure('clients:get')
  .input(getClientInput) // opcional; sin él no se acepta payload
  .use(requireAuth) // guards, en orden; lanzan AppError. Rechaza si hay un cambio de contraseña pendiente
  .handler(async ({ input, ctx }) => clientsService.get(input.id, ctx))
```

El router valida el input, ejecuta los guards y el handler, y devuelve siempre un envelope `{ ok, data | error }`. Registra el módulo en `src/main/modules/index.ts` y expón el método en `src/preload/index.ts` y `src/shared/api.ts`.

## Notas

- `npm install` activa el hook de pre-commit. Al hacer `git commit`, `lint:staged` pasa ESLint con correcciones completas y Prettier solo sobre los archivos staged. Para saltarlo usa `git commit --no-verify`; `npm run check` sigue siendo la verificación completa antes de entregar.
- Si `npm run dev` falla con `Cannot read properties of undefined (reading 'on')` y `electron.app`, el entorno tiene exportada `ELECTRON_RUN_AS_NODE`. Arráncalo con `env -u ELECTRON_RUN_AS_NODE npm run dev`.
