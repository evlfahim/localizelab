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

## Status
Step 1 (scaffold) done. Scanner, diff, stale analysis, CLI commands and web UI land in later steps.
