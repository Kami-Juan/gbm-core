# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, or
- **`GLOSSARY-MAP.md`** at the repo root if it exists: it points at one `GLOSSARY.md` per context. Read each one relevant to the topic.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. In multi-context repos, also check `src/<context>/docs/adr/` for context-scoped decisions.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## Design source of truth

The backend design lives in `docs/design/backend-foundation.md`. Start from the ticket and read only the sections it touches:

| Ticket | Sections                                                  |
| ------ | --------------------------------------------------------- |
| #2     | Foundations: toolchain, UI kit y gates — §2–3, §12        |
| #3     | Walking skeleton y pipeline — §4.2, §4.7, §12, §13.2–13.3 |
| #4     | Fundación RBAC y seed — §6, §7.2–7.3, §11                 |
| #5     | Autenticación y sesión — §5, §9.1                         |
| #6     | Gestión de usuarios — §8.3, §9.2                          |
| #7     | Gestión de roles — §6.5, §8.3, §9.3                       |
| #8     | Gestión de clientes — §4.4, §7.4, §8.3, §9.4              |
| #9     | Gestión de proyectos — §4.5, §7.5, §8.3, §9.5             |
| #10    | Aceptación y hardening operativo — §12–13, §15            |

Section §3 is normative for file placement: `src/main/app/` for bootstrap and window, `src/main/platform/` for env, logging and IDs, and `src/preload/index.d.ts` for the `window.api` declaration.

Fetch #1 only when the ticket or the design leaves scope unclear; do not re-read the parent spec for every ticket.

## File structure

Single-context repo (most repos):

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context repo (presence of `GLOSSARY-MAP.md` at the root):

```
/
├── GLOSSARY-MAP.md
├── docs/adr/                          ← system-wide decisions
└── src/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/                  ← context-specific decisions
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
