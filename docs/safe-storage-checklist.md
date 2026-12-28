# Checklist manual de `safeStorage`

La sesión guardada depende del cifrado del sistema operativo, que los tests sustituyen por uno falso. Este checklist se repite en cada sistema antes de entregar un cambio en `session-store.ts`, en el arranque o una actualización de Electron.

## Preparación

Usa una base desechable (nunca la de trabajo) con `npm run db:migrate` y `npm run db:seed`, y arranca la app con `npm run dev` (o con `npm run build` y `npx electron .`, que es como se hizo la verificación de Linux registrada abajo). La sesión se maneja desde la consola de DevTools:

```js
await window.api.auth.signIn({ username: 'admin', password: '…' })
await window.api.auth.getSession()
await window.api.auth.signOut()
```

El archivo es `auth.session` dentro de `userData`:

| Sistema | Ruta                                                  |
| ------- | ----------------------------------------------------- |
| Linux   | `~/.config/gbm-core/auth.session`                     |
| Windows | `%APPDATA%\gbm-core\auth.session`                     |
| macOS   | `~/Library/Application Support/gbm-core/auth.session` |

## Con cifrado del sistema

1. Inicia sesión. `auth.session` existe y no contiene el token en texto (compara con `select token from session`).
2. Cierra la app y ábrela: `getSession()` devuelve el usuario.
3. Cierra sesión: `auth.session` desaparece.
4. Los logs de la terminal no muestran contraseñas, tokens ni correos `@gbm.com`.

Además, por sistema:

- **Linux**: el archivo empieza por `v11` (`head -c3`) y tiene permisos `600`.
- **Windows**: inicia sesión en Windows con otra cuenta, copia allí `auth.session` en su `userData` y comprueba que `getSession()` devuelve `null`.
- **macOS**: el primer arranque puede pedir acceso al Llavero. Acéptalo y repite el paso 2; después recházalo y comprueba que la app abre y pide iniciar sesión.

## Sin cifrado del sistema (solo Linux)

Arranca con `npm run dev -- -- --password-store=basic`.

1. Inicia sesión: funciona, pero `auth.session` no se crea y el log avisa `the session will not survive a restart`.
2. Cierra y abre la app: `getSession()` devuelve `null`.

En este modo Electron afirma que sí puede cifrar, pero usa una clave fija incluida en Chromium (prefijo `v10`). Por eso la app no escribe el archivo.

## Resultados

| Sistema                                     | Fecha      | Electron | Resultado                                               |
| ------------------------------------------- | ---------- | -------- | ------------------------------------------------------- |
| Linux Mint 22.3 (Cinnamon, gnome-libsecret) | 2026-12-28 | 45.5.0   | Correcto, con y sin llavero (build de producción, Xvfb) |
| Windows                                     | pendiente  |          | No hay equipo disponible                                |
| macOS                                       | pendiente  |          | No hay equipo disponible                                |
