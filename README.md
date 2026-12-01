# LocalizeLab

Local-first i18n workbench: scans your code, ties every translation key to its usages, diffs locales, flags stale keys, and offers one-click edits — with a web UI now and a VS Code plugin later.

## Screenshots

_Screenshots coming soon — see `docs/screenshots/`._

## Why LocalizeLab?

| Tool | What it does | What LocalizeLab adds |
| --- | --- | --- |
| Sherlock | Inline decorations for i18n keys | Usage-aware key-to-code linking and stale-key detection beyond inline decorations |
| l10n-dev/translate-i18n-vscode | Translation suggestions | Fully local-first (no paid service required) with optional local/offline AI assist |
| i18ntk-vscode | Health tree for i18n | Visual diff/grid editor and one-click edits on top of the health tree |
| vscode-extension-i18n-helper | Hover details | Full locale diffing and stale-key flagging beyond hover details |

## Features

- **Code scanner** — extract `t()` / `i18n.t()` / `$t()` / `_()` / `__()` keys from JS/TS/Python/Go/Ruby/Java/PHP/Rust with file:line references
- **Locale diff view** — side-by-side per-language comparison of keys, values, and placeholders
- **Stale key detection** — unused keys, keys missing in some locales, values changed since last sync (git-aware)
- **One-click edits** — inline edit of a translation value with instant write-back to the locale file
- **Health tree** — per-language coverage, missing, unused, placeholder-mismatch, and expansion-risk badges
- **Translation grid editor** — spreadsheet view with inline cell editing across all locales
- **Reports** — exportable health report (JSON/HTML) for CI
- **Translation assist** — pluggable provider (local LLM / offline) with glossary support and placeholder preservation
- **CLI + local web app** sharing one core engine

## Install

```sh
npm install
npm run build
```

## Run

### CLI

```sh
npm run cli -- scan <dir>                 # extract keys + file:line usages (JSON)
npm run cli -- diff <dir>                 # per-key cross-locale comparison
npm run cli -- stale <dir>                # unused/missing/changed-since-HEAD keys
npm run cli -- report <dir>               # CI health report (JSON/HTML)
npm run cli -- suggest <dir> <key> <locale>
npm run cli -- serve <dir> [--port <n>]   # local API server for the web app
```

Default source locale is an `en*` locale if present, else the first found.

### Web app

```sh
npm run build
npm run cli -- serve <path-to-project>   # API on 127.0.0.1:4317
npm run dev                              # UI on localhost:5173
```

The UI has three views: **grid** (inline cell editing), **diff** (side-by-side comparison), and **health** (coverage, unused, missing, changed-since-HEAD). The sidebar lists every key with badges.

## Tests

```sh
npm test
```

## VS Code plugin (planned)

The core engine (`packages/core`) is UI-agnostic, so it can be wrapped as a VS Code extension without changes:

- **Sidebar (health tree)** — Activity Bar view calling `loadProjectState()` / `analyzeStale()` / `buildReport()`
- **Editor hovers** — `HoverProvider` on key usages showing values across locales and file:line references
- **Code actions / one-click edits** — `CodeActionProvider` offering inline value edits, written back via `setLocaleValue()` / `saveLocaleFile()`
- **Document links** — link a key in the editor to its locale-file entry

Suggested layout: `packages/vscode-extension` with `package.json` (`contributes.views`, `contributes.commands`), a thin `extension.ts` importing the core, and the same `packages/core` build as a dependency.

## Status

Steps 1-16 done: scaffold, scanner, locale parsers/writers, diff engine, stale-key analysis, CLI, web app, one-click edits, translation assist, CI report export, integration tests, friendly errors, CLI help/report-output fixes, untracked-file stale fix, port-in-use handling and offline-suggest marking.
