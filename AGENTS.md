# gbm-core

## Commands

`npm run check` (typecheck, lint, format, knip, tests) is the handoff gate. Setup and scripts: `README.md`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues at `Kami-Juan/gbm-core`, driven by the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, each label string equal to its role name (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Before implementing a ticket, read `docs/agents/domain.md`: it maps the ticket to the design sections to read. Vocabulary is in `GLOSSARY.md`, decisions in `docs/adr/`.
