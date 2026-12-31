# PROTOTYPE (#26, #27): estructura de la app y sesión

Código desechable. Vive en la rama compartida `prototype/26-app-shell-projects`, que no llega a `main`. Elección del paso 1: tag `proto/26-A`. Proceso: `docs/design/prototype-process.md`.

```bash
npm run prototype   # solo el renderer, en el navegador; no necesita PostgreSQL ni .env
npm run dev         # el mismo prototipo dentro de Electron, a 1200×800
```

La barra flotante cambia persona y escenario y puede terminar la sesión en cualquier momento. La URL los guarda: `?persona=lectura&scenario=empty&theme=dark`.

## Paso 2 (#27): inicio de sesión y cuenta

Construido sobre la variante A (las variantes B y C del paso 1 se quitaron; siguen en el tag `proto/26-A`).

| Escenario                      | Qué fuerza                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| Sin sesión                     | Empieza en el inicio de sesión                                                        |
| Credenciales inválidas         | Todo intento falla con «Usuario o contraseña incorrectos.»                            |
| Cambio de contraseña pendiente | La cuenta de la persona entra con cambio obligatorio (como tras un Password Reset)    |
| Sesión terminada               | La sesión muere antes de la primera consulta; vuelve a entrar con «Tu sesión terminó» |

- **Cuentas:** el usuario de cada persona (`admin`, `mrivas`, …) con la contraseña `demo1234`; `baja` es un User desactivado y recibe el mismo error que una contraseña mala. La pantalla ofrece botones para rellenarlas.
- **Terminar sesión** (barra): la sesión muere en el «servidor»; la pantalla lo descubre en su siguiente consulta, como en la app real. El mismo User vuelve donde estaba (ruta, filtros); otro empieza en Projects. Cerrar sesión desde el menú siempre deja la siguiente entrada en Projects.
- **Tema:** se elige en el menú de cuenta (claro por defecto), se guarda en `localStorage` por equipo y el inicio de sesión lo sigue. `?theme=` lo fuerza.
- **Cambiar contraseña:** diálogo del menú de cuenta y pantalla obligatoria comparten formulario. Valida con `changePasswordInput`; la contraseña actual errónea se marca junto al campo.

## Reglas copiadas

- `fake-api.ts` replica `auth.procedures.ts` y `auth.guard.ts`: sin sesión → `unauthorized`; con cambio pendiente → `forbidden` con `password_change_required`; solo `get-session`, `change-password` y `sign-out` pasan.
- `ProjectSummary.address` se simula: es un cambio de backend aceptado que el contrato aún no tiene.
- No hay escrituras de Projects: crear, editar, archivar y cambiar el status muestran un aviso (#28).

## No prototipado

- Confirmación al cerrar el diálogo de contraseña con datos escritos.
- Segundo campo de «repetir contraseña»: el contrato no lo tiene; se cambió por el botón de mostrar contraseña.
