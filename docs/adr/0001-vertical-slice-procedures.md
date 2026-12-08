# Vertical-slice procedures over layered use cases

The legacy app modeled every operation as a use-case class plus a controller class, with `Either`/`Result` and per-operation DTO and error files. We replace that with vertical slices: each module owns a Zod contract, a repository, a service, and an IPC file, and a `procedure` pipeline applies input validation, authentication, and permission checks before the handler. Errors are thrown as `AppError` and mapped once at the IPC boundary.

Ten more modules are expected, so the pattern has to stay cheap to extend: modules register themselves in `main/modules/index.ts`, each module writes only its own tables, cross-module reads go through the owning service (or a read-only `*.queries.ts`), and multi-table writes run inside `withTransaction`. The trade-off is that business rules live in small services rather than in use-case classes; a service that grows past one responsibility is split, not wrapped in another layer.
