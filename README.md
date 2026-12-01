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
- `npm run cli -- serve <dir> [--port <n>]` — start the local API server (default port 4317)
- `npm run cli -- --help` — run the CLI

## CLI
`localize` (from `packages/core`, or `npm run cli -- <cmd>`):
- `localize scan <dir>` — extract translation keys + file:line usages (JSON)
- `localize diff <dir> [--source <locale>]` — per-key cross-locale comparison (JSON)
- `localize stale <dir> [--source <locale>]` — unused/missing/changed-since-HEAD keys (JSON)
- `localize report <dir> [--source <locale>] [--format json|html|both] [--out <file>] [--fail-on error|warning|never]` — CI health report (JSON/HTML). Exits 1 when errors are found (or warnings with `--fail-on warning`), 0 otherwise. `--format both` writes an HTML report plus a sibling JSON file.
- `localize serve <dir> [--port <n>]` — start the local API server used by the web app

Default source locale is an `en*` locale if present, else the first found.

## Web app
The web app (`apps/web`) is a Vite + React SPA that talks to the local API server (`localize serve <dir>`) via a `/api` proxy.

1. `npm run build`
2. `npm run cli -- serve <path-to-project>` — serves the API on 127.0.0.1:4317
3. `npm run dev` — opens the UI on localhost:5173

The UI has three views:
- **grid** — translation grid editor with inline cell editing (click a cell to edit, Enter/blur saves, Escape cancels)
- **diff** — per-key side-by-side comparison with placeholder-mismatch and expansion-risk warnings
- **health** — per-locale coverage, unused keys, missing keys, and values changed since HEAD

The sidebar lists every key (from code + locales) with badges for unused/missing/placeholder/expansion-risk.

## Status
Steps 1-7 done: scaffold, scanner, locale parsers/writers, diff engine, stale-key analysis, CLI, web app (health tree sidebar, locale diff view, translation grid editor with inline cell editing).

## Translation assist

Optional, pluggable translation assist with glossary support and placeholder preservation.

- `localize suggest <dir> <key> <locale> [--source-text <t>]` — prints a JSON suggestion.
- Web UI: ✨ button on each grid cell suggests and writes the value back.
- Provider: set `LOCALIZE_LLM_ENDPOINT` (e.g. `http://localhost:11434`) to use a local Ollama-style `/api/generate` endpoint; otherwise the deterministic offline provider is used. `LOCALIZE_LLM_MODEL` overrides the model.
- Glossary: `glossary.json` at the project root — either flat `{ "term": "translation" }` or per-locale `{ "fr": { "term": "translation" } }`.
- Placeholders (`{name}`, `%s`, etc.) are preserved; if a provider drops them, the suggestion falls back to the source text and `fallback: true` is reported.
