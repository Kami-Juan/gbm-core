# PROTOTYPE (#26): estructura de la app, lista y detalle de proyectos

Código desechable. Vive en la rama compartida `prototype/26-app-shell-projects`, que no llega a `main`. Elección del paso 1: tag `proto/26-A`. Proceso: `docs/design/prototype-process.md`.

```bash
npm run prototype   # solo el renderer, en el navegador; no necesita PostgreSQL ni .env
npm run dev         # el mismo prototipo dentro de Electron, a 1200×800
```

La barra flotante cambia de variante (también con ← y →), persona y escenario. La URL los
guarda: `?variant=B&persona=lectura&scenario=empty`.

| Variante | Estructura                                                                   |
| -------- | ---------------------------------------------------------------------------- |
| A        | Barra lateral y cabecera en un solo marco, contenido redondeado, página      |
| B        | Riel de iconos, lista de dos líneas y detalle siempre a la vista             |
| C        | Módulos arriba, status como pestañas, tabla ancha y detalle en panel lateral |

A está refinada con la referencia del mantenedor: Figtree, azul `#3b82f6` y filtros en
píldora. `?tone=dark` deja el contenido oscuro, con el marco en verde petróleo; el claro contradice el §5 del diseño hasta
que se decida.

No hay escrituras: crear, editar, archivar y cambiar el status muestran un aviso (#28).

`ProjectSummary.address` se simula: es un cambio de backend aceptado que el contrato aún no
tiene.
