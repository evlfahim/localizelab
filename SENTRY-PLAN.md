# LocalizeLab

> A local-first i18n workbench that scans your code, ties every translation key to its usages, diffs locales, flags stale keys, and offers one-click edits — with a web UI now and a VS Code plugin later.

Task: LocalizeLab: local-first i18n workbench that scans strings, diffs locales and flags stale keys, better than localization tools by tying every key to code and proposing one-click edits, later a VS Code plugin #i18n #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- Sherlock: adds usage-aware key-to-code linking and stale-key detection beyond inline decorations
- l10n-dev/translate-i18n-vscode: fully local-first (no paid service required) with optional AI translation
- i18ntk-vscode: adds a visual diff/grid editor and one-click edits on top of its health tree
- vscode-extension-i18n-helper: goes beyond hover details to full locale diffing and stale-key flagging

## Features
- Code scanner: extract t()/i18n.t()/$t()/_()/__() keys from JS/TS/Python/Go/Ruby/Java/PHP/Rust with file:line references
- Locale diff view: side-by-side per-language comparison of keys, values, and placeholders
- Stale key detection: keys unused in code, keys missing in some locales, values changed since last sync
- One-click edits: inline edit of a translation value with instant write-back to the locale file
- Health tree: per-language coverage, missing, unused, placeholder-mismatch, and expansion-risk badges
- Translation grid editor: spreadsheet view with inline cell editing across all locales
- Reports: exportable health report (JSON/HTML) for CI
- Optional local/offline translation assist (pluggable provider, e.g. local LLM) with glossary support
- CLI + local web app sharing one core engine

## Stack
TypeScript/Node.js core engine (scanner, diff, stale-key analysis, file I/O) with a local web UI (Vite + React) served on localhost; no paid services required

## Becoming a plugin
VS Code extension wrapping the same TypeScript core: activity-bar sidebar (health tree), editor hovers/decorations, document links, and one-click code actions; core stays UI-agnostic so the web app and plugin share it

## Steps
- [x] 1. Scaffold the project: npm workspace with packages/core (engine) and apps/web (Vite+React), plus a test runner (vitest)
- [ ] 2. Write core scanner: regex/AST-based extraction of translation keys and file:line usages for JS/TS/Python/Go/Ruby/Java/PHP/Rust
- [ ] 3. Add locale file parsers/writers for JSON/JSONC, YAML, and .properties with round-trip preservation
- [ ] 4. Implement locale diff engine: per-key comparison across languages, placeholder-mismatch and expansion-risk checks
- [ ] 5. Implement stale-key analysis: unused keys, missing keys per locale, and values changed since last sync (git-aware)
- [ ] 6. Build the CLI: `localize scan`, `localize diff`, `localize stale`, `localize report` commands with JSON output
- [ ] 7. Build the web app: health tree sidebar, locale diff view, and translation grid editor with inline cell editing
- [ ] 8. Add one-click edits: inline value editing with write-back to locale files and undo support
- [ ] 9. Add optional translation assist: pluggable provider interface (local LLM/offline) with glossary and placeholder preservation
- [ ] 10. Add CI report export: JSON/HTML health report with exit codes for missing/stale keys
- [ ] 11. Write integration tests covering scan->diff->stale pipeline on a fixture project
- [ ] 12. Write the README: how to run the CLI and web app locally, and how to wrap the core as a VS Code plugin (sidebar, hovers, code actions)
