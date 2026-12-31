# Diseño — Renderer GBM Core

**Estado:** acordado
**Fecha:** 2026-12-28
**Actualizado:** 2026-12-30, con el prototipo A elegido en #26 y la sesión y cuenta de #27
**Alcance:** pantallas, navegación y permisos en la interfaz. El backend (`backend-foundation.md`) es la fuente de verdad de lo que el software puede hacer.

---

## 1. Alcance

Pantallas para lo que el backend ya ofrece: sesión, proyectos, clientes, usuarios y roles.

**Fuera de alcance en esta iteración:** panel de inicio, ver o restaurar archivados, auditoría, diseño móvil, detección de ediciones simultáneas y que un User edite su propio nombre.

### Cambios de backend aceptados

| Cambio                                                               | Lo necesita       |
| -------------------------------------------------------------------- | ----------------- |
| `ProjectSummary` incluye `address`                                   | Lista de Projects |
| `UserSummary` incluye `mustChangePassword`                           | Lista de Users    |
| El seed crea el Role `Arquitecto` en lugar de `User` (ver sección 2) | Alta de Users     |

Nada más del contrato cambia. No hay datos reales que conservar: las bases de desarrollo se recrean tras el cambio del seed.

---

## 2. Quién usa la aplicación

| Persona         | Puede                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| **Admin** (uno) | Todo. Es el Seeded Admin; en la interfaz, «Administrador principal».       |
| **Arquitecto**  | Leer, crear y editar Clients y Projects. No archiva. No ve Users ni Roles. |

Permisos de `Arquitecto`: `clients:read`, `clients:create`, `clients:update`, `projects:read`, `projects:create`, `projects:update`.

La interfaz se guía por `SessionUser.permissions` e `isAdmin`, nunca por el nombre del Role: el Admin puede crear otros.

---

## 3. Reglas comunes

### Permisos

- Lo que un User no puede hacer se oculta, incluidos los módulos en la navegación.
- Una acción se muestra deshabilitada, con el motivo, solo si el User tiene el Permission y lo impide el estado del registro.
- Tras entrar se abre Projects o, sin `projects:read`, el primer módulo legible. Sin ninguno: pantalla «No tienes acceso todavía».
- Sin `clients:read` no hay filtro de Client ni enlace a su detalle; el nombre del Client sí se ve en el Project.

### Listas

- Búsqueda al escribir, 20 filas por página, orden por las columnas que admite el contrato.
- Volver a una lista conserva filtros, orden y página.

### Formularios

- Un editor carga siempre datos recientes y envía solo los campos cambiados. Si dos personas editan a la vez, gana el último guardado.
- Cerrar con cambios sin guardar pide confirmación.

### Errores

| Situación                                  | Comportamiento                                              |
| ------------------------------------------ | ----------------------------------------------------------- |
| `validation_error` y conflictos de nombre  | Mensaje junto al campo; el formulario conserva sus datos.   |
| `not_found`                                | «Ya no está disponible», con vuelta a la lista.             |
| `forbidden`                                | Mensaje breve, se recarga la sesión y se oculta lo perdido. |
| `forbidden` con `password_change_required` | Pantalla de cambio obligatorio.                             |
| `unauthorized` fuera del inicio de sesión  | Inicio de sesión con «Tu sesión terminó».                   |
| `internal_error`                           | Mensaje con «Reintentar» y el `requestId` como referencia.  |

Cada pantalla cubre además carga, lista vacía y búsqueda sin resultados.

### Vocabulario visible

| Glosario               | Interfaz                                                 |
| ---------------------- | -------------------------------------------------------- |
| Archive                | Archivar; avisa de que no se puede deshacer desde la app |
| Borrar un Role         | Eliminar                                                 |
| Active / Inactive User | Desactivar / Reactivar                                   |
| Seeded Admin           | Administrador principal                                  |
| Project Status         | Borrador, Activo, En pausa, Completado, Cancelado        |

---

## 4. Pantallas

### 4.1 Sesión

- **Inicio de sesión:** username y contraseña. Un User desactivado recibe el mismo «Usuario o contraseña incorrectos» que cualquier credencial inválida. Tras un error de credenciales se conserva el username, se vacía la contraseña y el foco vuelve a ella. Ante un `internal_error` el botón pasa a «Reintentar».
- **Cambio obligatorio:** pide otra vez la contraseña temporal y una nueva, sin campo de confirmación: cada contraseña lleva un botón para mostrarla. Solo permite cambiarla o cerrar sesión. Al terminar abre Projects.
- **Sesión terminada:** lleva al inicio de sesión con «Tu sesión terminó» y se pierde lo no guardado. El mismo User vuelve a la pantalla donde estaba, con su búsqueda y filtros; otro User empieza en Projects. Cerrar sesión desde el menú también deja la siguiente entrada en Projects.
- **Menú de cuenta:** Display Name y Role, «Cambiar contraseña» (un diálogo), el tema (claro u oscuro) y «Cerrar sesión». Cambiar la contraseña cierra las demás sesiones del User.

### 4.2 Projects

- **Lista:** nombre con la dirección debajo, Client, status, inicio y fin. Los más nuevos primero, sin control propio. Filtros por status y por Client. Incluye los terminados. Medidas y filtros en la sección 5.
- **Detalle:** página propia con todos los datos y, aparte, quién lo creó, cuándo y la última edición.
- **Status:** se cambia con botones que muestran solo los pasos válidos, nunca desde el formulario. Completar y Cancelar piden confirmación, porque son finales.
- **Editar:** permitido también en un Project completado o cancelado; solo el status queda fijo.
- **Crear:** empieza en Borrador, con Activo como opción. El selector de Client ofrece «Crear cliente» pidiendo solo el nombre, si el User tiene `clients:create`.
- **Archivar:** con confirmación, desde cualquier status.

### 4.3 Clients

- **Lista:** nombre, contacto, correo y teléfono.
- **Detalle:** datos de contacto, notas, sus Projects y «Nuevo proyecto» con el Client ya elegido. Los Projects requieren `projects:read`.
- **Archivar:** deshabilitado, con el motivo, si tiene Projects sin archivar. Sin `projects:read` no se puede saber antes: se muestra el conflicto del backend.

### 4.4 Users (solo Admin)

- **Lista:** activos por defecto, con filtros por estado y Role, y marca «Contraseña pendiente».
- **Crear y resetear contraseña:** el Admin la escribe o usa «Generar». Se muestra una sola vez, con botón de copiar, para entregarla en persona.
- **Username:** editable, con aviso de que el anterior no podrá volver a usarse, ni siquiera por el mismo User.
- **Administrador principal:** aparece en la lista; no se puede cambiar su Role, resetear ni desactivar.
- **Roles asignables:** todos menos el Admin Role.

### 4.5 Roles (solo Admin)

- **Lista:** nombre, descripción, número de Permissions y de Users.
- **Editor de Permissions:** agrupado por módulo. Cualquier acción activa el `read` de su módulo; `projects:create` y `projects:update` activan también `clients:read`. Quitar un `read` quita lo que depende de él.
- **Role sin Permissions:** permitido, con aviso.
- **Guardar:** muestra «Afecta a N usuarios» y pide confirmación solo si se quitan Permissions. El cambio se aplica en la siguiente acción de cada User.
- **Eliminar:** deshabilitado, con el motivo, si hay Users asignados.
- **Admin Role:** visible y de solo lectura.

---

## 5. Aspecto

Prototipo A, «Marco y página», elegido en #26. Vale para todas las pantallas. Referencia ejecutable: rama `prototype/26-app-shell-projects` (`npm run prototype`), que no llega a `main`.

### 5.1 Estructura

- **Marco:** barra lateral y cabecera son una sola superficie, sin línea entre ambas. Tiene un resplandor desde la esquina superior izquierda y una textura de puntos (1px cada 6px, blanco al 16%) que se desvanece desde esa esquina.
- **Barra lateral:** fija, sin colapsar, de 192 a 224px según el ancho (20vw). Arriba la marca: cuadro de 36px en color primario con icono de compás y «GBM Core». Debajo «Trabajo», una línea y «Administración», uno seguido del otro.
- **Elemento de navegación:** 44px de alto, icono de 18px y texto de 15px. El activo lleva una barra de 4px en el borde izquierdo, fondo translúcido, texto en negrita y el icono en el color de acento del marco.
- **Cabecera:** 64px. A la izquierda el nombre del módulo; en un detalle, un botón circular de 40px «Volver a la lista» y la ruta `Módulo › nombre del registro` (el nombre se recorta si no cabe). A la derecha el Username, el Role debajo (el Admin se muestra como «Administrador principal») y un avatar de 40px con las iniciales de las dos primeras palabras del Display Name.
- **Hoja de contenido:** esquina superior izquierda de 28px. Se desplaza sola; el marco no se mueve. Contenido centrado, ancho máximo de 1152px, margen lateral de 24px (32px desde 1024px).
- **Página de lista:** título de 28px a la izquierda y el único botón primario a la derecha, sin subtítulo. Debajo, una tarjeta que contiene búsqueda y filtros, la tabla y la paginación.
- **Página de detalle:** título; Project Status y fechas; fila de acciones (primero los pasos de status, luego Editar, y Archivar dentro de «Más acciones»); y dos tarjetas, «Datos del proyecto» (dos tercios) y «Registro» (un tercio), apiladas bajo 1024px.
- Clients, Users y Roles siguen el mismo patrón de lista y de detalle.

### 5.2 Lista de Projects

- Búsqueda en píldora (máximo 320px) con el texto «Buscar por nombre o dirección».
- Filtros «Status» y «Cliente» como píldoras de borde punteado con ⊕. Al elegir, la píldora se rellena, muestra el valor en negrita y añade ✕. El menú de status lleva un punto de color por opción. «Limpiar todo» aparece si hay búsqueda o filtros.
- Orden inicial: creación descendente. No tiene control propio. Nombre, Status e Inicio se ordenan desde la cabecera: ascendente, descendente, orden inicial.
- Filas de 64px: nombre en negrita con la dirección debajo. La fila entera abre el detalle y el nombre es un botón para teclado.
- Anchos a partir de 1024px: Cliente 192px, Status 120px, Inicio y Fin 112px; el nombre ocupa el resto.
- 20 por página: «1–20 de N» a la izquierda, «Página X de Y» y anterior/siguiente a la derecha.
- Mientras se recarga, las filas se atenúan en lugar de desaparecer.

### 5.3 Colores

El color primario es el mismo en ambos temas: `#3B82F6` con texto blanco. El azul significa «aquí puedes actuar» o «estás aquí».

Contenido:

| Función                           | Claro (por defecto) | Oscuro    |
| --------------------------------- | ------------------- | --------- |
| Fondo                             | `#FFFFFF`           | `#0B1220` |
| Superficies (tarjetas, menús)     | `#FFFFFF`           | `#131C2E` |
| Cabecera de tabla y fondo apagado | `#F6F8FC`           | `#172A4A` |
| Resaltado al pasar                | `#EEF4FF`           | `#172A4A` |
| Texto                             | `#172139`           | `#F1F5F9` |
| Texto secundario                  | `#5B6784`           | `#A3B1C6` |
| Bordes                            | `#E6EAF3`           | `#243049` |
| Borde de campos                   | `#C8D0E0`           | `#6B7C96` |
| Enlaces y texto seleccionado      | `#1D4ED8`           | `#60A5FA` |
| Foco                              | `#3B82F6`           | `#60A5FA` |
| Error                             | `#C62828`           | `#F87171` |
| Botón destructivo                 | `#B91C1C`           | `#B91C1C` |

Project Status (la etiqueta siempre incluye la palabra; fondo al 15% y borde al 30% del mismo color):

| Status             | Claro                      | Oscuro                     |
| ------------------ | -------------------------- | -------------------------- |
| Borrador (gris)    | `#475569`                  | `#CBD5E1`                  |
| Activo (azul)      | `#1D4ED8`                  | `#93C5FD`                  |
| En pausa (ámbar)   | `#A15C07`                  | `#FCD34D`                  |
| Completado (verde) | `#047857`                  | `#6EE7B7`                  |
| Cancelado          | gris, sin fondo, con icono | gris, sin fondo, con icono |

Marco:

| Función                   | Claro (azul marino) | Oscuro (verde petróleo) |
| ------------------------- | ------------------- | ----------------------- |
| Fondo                     | `#09255B`           | `#0F4A47`               |
| Resplandor                | `#123A8C`           | `#135C57`               |
| Texto                     | `#E7EEFF`           | `#EAFAF7`               |
| Texto secundario          | `#A9BBE2`           | `#B4D8D3`               |
| Barra del elemento activo | `#3B82F6`           | `#5EEAD4`               |
| Icono activo y foco       | `#93C5FD`           | `#5EEAD4`               |
| Fondo del elemento activo | `#60A5FA` al 20%    | blanco al 12%           |
| Línea separadora          | blanco al 12%       | blanco al 12%           |

### 5.4 Tipografía, medidas y componentes

- **Figtree** incluida en la app (la CSP bloquea Google Fonts). 14px de base, 15px en navegación, nombres y filtros, títulos de 28px en negrita. Cifras alineadas en fechas y contadores.
- **Esquinas:** 12px de base; tarjetas y botones grandes 16px; búsqueda, filtros, etiquetas y avatar en píldora.
- **Alturas:** controles 36px; búsqueda y filtros 44px; botón primario de página 48px; acciones del detalle 44px.
- **Sombras:** suaves en tarjetas y menús; el botón primario lleva una sombra azul.
- **Botones:** un solo botón primario por pantalla; los demás, de contorno.
- **Iconos:** Lucide.
- **Movimiento:** 150 a 200ms; respeta `prefers-reduced-motion`.
- **Componentes:** shadcn/ui sobre Radix.
- Los colores se definen como tokens por función; las pantallas no usan valores sueltos.

### 5.5 Tema

- Claro y oscuro. Claro por defecto. Se elige en el menú de cuenta.
- La preferencia se guarda por equipo, no por User, y no toca el backend. No se sigue el tema del sistema operativo.
- El fondo de la ventana es el del marco claro (`#09255B`), para no destellar en blanco en ningún tema.
- **Selector:** en el menú de cuenta, bajo «Tema», dos opciones con icono (Claro, Oscuro). Elegir una cambia la interfaz al instante y deja el menú abierto, para ver el efecto.
- **Inicio de sesión:** sigue el tema. El marco (azul marino o verde petróleo) ocupa toda la ventana y la tarjeta usa las superficies del tema.

- **Ventana:** 1200×800, mínimo 960×640.
- **Contraste conocido:** el texto blanco sobre `#3B82F6` queda en 3.7:1. Aceptado al elegir A.

---

### 5.6 Sesión y cuenta

Prototipo «Sesión y cuenta», elegido en #27 (`proto/27-A`).

- **Pantallas de sesión** (inicio de sesión y cambio obligatorio): el marco con su resplandor y su textura ocupa toda la ventana. Arriba la marca (cuadro de 36px y «GBM Core») y debajo una tarjeta de 384px de ancho, 16px de esquina, 28px de margen interior y sombra marcada, centrada con su borde superior al 12% de la altura.
- **Contenido de la tarjeta:** título de 28px en negrita, una línea de texto secundario, campos de 44px con esquina de 12px, y el único botón primario de 48px a todo el ancho y esquina de 16px. En el cambio obligatorio, «Cerrar sesión» va debajo como botón de texto.
- **Avisos:** «Tu sesión terminó» es un aviso informativo (azul) sobre los campos. Un error de credenciales o de servidor es un aviso rojo con el mensaje; el de servidor añade la referencia (`requestId`). Un error de campo va debajo del campo, en rojo, y el formulario conserva lo escrito.
- **Menú de cuenta:** 256px de ancho, esquina de 16px. Sus opciones miden 40px.
- **Diálogo «Cambiar contraseña»:** hasta 448px, esquina de 16px, con «Cancelar» y el botón primario a la derecha.
- **Contraseñas:** de 8 a 128 caracteres y distinta de la actual; una contraseña actual errónea se marca junto al campo.

## 6. Prototipos

Los pasos 1 y 2 están hechos: en el 1 gana la variante A y el 2 tiene una sola versión. Cada paso se prototipa en la rama compartida, el usuario elige y después se escribe el código real en su propio ticket. El proceso completo está en `docs/design/prototype-process.md`.

- Pantallas React desechables con componentes shadcn, en una rama que no llega a `main`.
- Usan un `window.api` falso en memoria que valida con los contratos Zod reales y copia las reglas de los servicios.
- Una barra flotante cambia de variante, persona y escenario.

| Paso | Escenario                                                                     | Variantes | Resultado       |
| ---- | ----------------------------------------------------------------------------- | --------- | --------------- |
| 1    | Estructura de la app, lista y detalle de Projects                             | 3         | A, `proto/26-A` |
| 2    | Inicio de sesión, cambio obligatorio, sesión terminada, menú de cuenta y tema | 1         | A, `proto/27-A` |
| 3    | Crear y editar Project, cambios de status                                     | 1         | pendiente (#28) |
| 4    | Clients                                                                       | 1         | pendiente (#29) |
| 5    | Users                                                                         | 1         | pendiente (#30) |
| 6    | Roles y editor de Permissions                                                 | 3         | pendiente (#31) |

El código real del paso 2 va antes que el del paso 1: ninguna pantalla puede cargar datos sin sesión.
