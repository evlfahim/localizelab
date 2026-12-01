# LocalizeLab

Local-first i18n workbench: scans code, ties every translation key to its usages, diffs locales, flags stale keys, and offers one-click edits.

## Layout
- `packages/core` — TypeScript engine (scanner, diff, stale-key analysis, file I/O) + `localize` CLI
- `apps/web` — Vite + React local web app

## Commands
- `npm install` — install workspace deps
- `npm run build` — build core + web
- `npm test` — run all tests
- `npm run dev` — start the web app on localhost:5173
- `npm run cli -- --help` — run the CLI

## CLI
`localize` (from `packages/core`, or `npm run cli -- <cmd>`):
- `localize scan <dir>` — extract translation keys + file:line usages (JSON)
- `localize diff <dir> [--source <locale>]` — per-key cross-locale comparison (JSON)
- `localize stale <dir> [--source <locale>]` — unused/missing/changed-since-HEAD keys (JSON)
- `localize report <dir> [--source <locale>]` — combined health report (JSON)

Default source locale is an `en*` locale if present, else the first found.

## Status
Steps 1-6 done: scaffold, scanner, locale parsers/writers, diff engine, stale-key analysis, CLI. Web UI and one-click edits land in later steps.
