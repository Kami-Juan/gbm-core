# PROTOTYPE (#26, #27, #28): estructura de la app, sesión y escrituras de Projects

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

## Paso 3 (#28): crear y editar proyectos

Una sola versión, sobre la variante A. Formulario, cambios de status y archivado.

| Escenario                  | Qué fuerza                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Sin clientes               | El selector de Client está vacío: solo ofrece «Crear cliente»                                                      |
| Error al guardar           | Toda escritura (proyecto, status, archivar, crear cliente) responde `internal_error`; el botón pasa a «Reintentar» |
| Archivado por otra persona | La primera escritura sobre un Project lo encuentra archivado: `not_found` y «Ya no está disponible»                |

- **Persona nueva:** «Crea proyectos, no clientes» (`lmarin`): el selector no ofrece «Crear cliente».
- **Formulario:** página propia (`Proyectos › Nuevo proyecto`, `Proyectos › nombre › Editar`). Crear elige Borrador o Activo; editar muestra el status solo como dato y manda solo los campos cambiados (con nada cambiado, «Guardar cambios» queda deshabilitado).
- **Errores de campo:** vienen de los contratos Zod reales y de la regla de fechas del servicio; se muestran junto al campo, el foco va al primero y el formulario conserva lo escrito.
- **Cambios sin guardar:** salir del formulario (Cancelar, volver, migas o menú lateral) pide «¿Salir sin guardar?».
- **Status:** los botones salen de `NEXT_STATUSES`, copiado del servicio. Completar y Cancelar piden confirmación; Pausar, Reanudar y Activar no.
- **Archivar:** «Más acciones» → confirmación → vuelve a la lista con aviso. Solo con `projects:delete`.
- **Crear cliente:** desde el selector, un diálogo pide solo el nombre. Un nombre repetido (sin distinguir mayúsculas) se marca junto al campo. El cliente creado queda elegido.

### Hallazgos para el código real

- `clientId` vacío falla en el contrato con el mensaje por defecto de Zod («Too small…»): el formulario lo traduce a «Elige un cliente.». Producción puede darle mensaje a `idSchema` o comprobarlo antes de enviar.
- El formulario de «Crear cliente» está dentro del de Project en el árbol de React: su `submit` burbujea y hay que detenerlo.

## Reglas copiadas

- `fake-api.ts` replica `auth.procedures.ts` y `auth.guard.ts`: sin sesión → `unauthorized`; con cambio pendiente → `forbidden` con `password_change_required`; solo `get-session`, `change-password` y `sign-out` pasan.
- `projects.service.ts`: transiciones de status (`conflict` con `invalid_status_transition`), Client no archivado (`clientId`), fecha de fin no anterior a la de inicio, `not_found` si el Project ya no existe. `clients.service.ts`: nombre único (`duplicate_client_name`).
- `ProjectSummary.address` se simula: es un cambio de backend aceptado que el contrato aún no tiene.

## No prototipado

- Confirmación al cerrar el diálogo de contraseña con datos escritos.
- Segundo campo de «repetir contraseña»: el contrato no lo tiene; se cambió por el botón de mostrar contraseña.
- Cerrar sesión desde el menú con un formulario con cambios: no pregunta (la sesión terminada ya los pierde, como pide el diseño).
- Editar un Client y archivarlo (#29).
