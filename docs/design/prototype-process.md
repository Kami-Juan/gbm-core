# Proceso de prototipos

**Estado:** vigente desde 2026-12-30
**Aplica a:** los tickets `Prototipo: …` del spec #25 y cualquier prototipo futuro de interfaz.

Un prototipo responde una pregunta de diseño. Su código es desechable; lo que sobrevive es la decisión, escrita en el ticket y en el diseño.

---

## Reglas

1. **Una sola rama compartida:** `prototype/26-app-shell-projects`. Todos los prototipos del spec #25 se apilan en ella. No se crea una rama por ticket ni se renombra.
2. **Nunca a `main`:** no se abre PR, no se hace merge y no se hace rebase ni merge de `main` dentro de la rama. Sí se empuja a `origin` para que no dependa de una máquina.
3. **Código real desde `main`:** el ticket de producción (#32, #33, …) se escribe en su propia rama desde `main`. Se reescribe; no se copia ni se cherry-pickea código del prototipo. Para consultarlo: `git show proto/<ticket>-<variante>:<ruta>` o un `git worktree`.
4. **Un tag por decisión:** cada paso elegido se marca con `proto/<ticket>-<variante>` (por ejemplo `proto/26-A`) apuntando al último commit de código de ese paso. Un tag no se mueve; la rama sí sigue creciendo.
5. **Commits por ticket:** cada paso se commitea con el prefijo `chore(prototype): … (#N)`. Así el rango de commits de cada ticket es verificable.

## Pasos

1. **Leer el ticket y la sección del diseño** (`docs/design/renderer-foundation.md`, §4 y §6). Si el ticket depende de otro ya cerrado, usar el tag de ese.
2. **Partir de la rama compartida**, ya empujada a `origin`. Crear el escenario en `src/renderer/src/prototype/`, reutilizando el shell, la API falsa y la barra.
3. **Hacer las variantes pedidas** en el ticket. Si hay una sola, no hace falta forzar alternativas.
4. **Probar el «Done when»:** cada escenario debe poder forzarse con la barra o con la URL (`?variant=`, `persona=`, `scenario=`, `tone=`). Pasar `npm run check` antes de commitear.
5. **El mantenedor elige.** No se cierra un ticket sin elección.
6. **Etiquetar la elección:** `git tag proto/<ticket>-<variante> <commit>` y `git push origin proto/<ticket>-<variante>`. El commit es el último de código, no el de documentación.
7. **Comentar el ticket** con: variante elegida, tag, rango de commits del paso y la razón en una o dos frases. No hace falta más.
8. **Cerrar el ticket** con `gh issue close`.
9. **Actualizar el diseño:** en §6, la columna «Resultado» del paso. Si cambia una regla o un color, también en §3 o §5.
10. **Actualizar el spec (#25):** el paso queda tachado en «Orden», con su tag.

## Qué no se hace

- No se promueve código del prototipo a producción.
- No se abren PRs de prototipos: el registro son el tag, el comentario y el diseño.
- No se pruebe la UI con tests automatizados; los prototipos se revisan a mano según el ticket.
- No se tocan los archivos de otro paso salvo para reutilizar componentes compartidos; si hace falta cambiar uno, se anota en el comentario del ticket.

## Ejemplo: paso 1

- Rama: `prototype/26-app-shell-projects`.
- Tag: `proto/26-A`, en el commit `df3b812`.
- Comentario en #26: variante A, tag, y los cambios de tema, fuente y azul añadidos tras la elección.
- Cierre de #26 y actualización de §6 del diseño y del spec #25.
