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
npm run dev
```

`npm run dev` abre el shell de Electron con React, Tailwind CSS y shadcn/ui. La conexión a PostgreSQL y la autenticación se incorporan en los siguientes tickets del backend.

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
| `npm run format`       | Prettier sobre todo el repositorio.               |
| `npm run format:check` | Verifica el formato sin escribir.                 |
| `npm run knip`         | Detecta archivos, exports y dependencias sin uso. |
| `npm test`             | Vitest, una sola ejecución.                       |
| `npm run test:watch`   | Vitest en modo watch.                             |
| `npm run db:up`        | Levanta PostgreSQL 16 con Docker Compose.         |
| `npm run db:down`      | Detiene PostgreSQL.                               |

`better-auth`, Drizzle, `pg` y `uuidv7` se instalan ahora para fijar un único lockfile; se conectan en los tickets de base de datos y autenticación. Por eso aparecen en `ignoreDependencies` de `knip.config.ts`.

## Estructura

```txt
src/
  main/       proceso principal de Electron
  preload/    bridge tipado expuesto como window.api
  renderer/   shell React + Tailwind + shadcn/ui
  shared/     tipos compartidos sin runtime de Electron
```

Las decisiones de arquitectura están en `docs/adr/` y el vocabulario del dominio en `GLOSSARY.md`.

## Notas

- Si `npm run dev` falla con `Cannot read properties of undefined (reading 'on')` y `electron.app`, el entorno tiene exportada `ELECTRON_RUN_AS_NODE`. Arráncalo con `env -u ELECTRON_RUN_AS_NODE npm run dev`.
