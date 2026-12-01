# Changelog

## 0.1.0

Initial release.

- Code scanner: `t()` / `i18n.t()` / `$t()` / `_()` / `__()` keys from JS/TS/Python/Go/Ruby/Java/PHP/Rust with file:line references
- Locale parsers/writers for JSON/JSONC, YAML, and .properties with round-trip preservation
- Locale diff engine: per-key cross-locale comparison, placeholder-mismatch and expansion-risk checks
- Stale-key analysis: unused keys, missing keys per locale, values changed since HEAD (git-aware, skips untracked files)
- CLI: `scan`, `diff`, `stale`, `report`, `suggest`, `serve` with JSON output and friendly errors
- Web app: health tree sidebar, locale diff view, translation grid editor with inline cell editing
- One-click edits with instant write-back to locale files
- Optional translation assist: pluggable provider (local LLM / offline) with glossary support and placeholder preservation
- CI report export (JSON/HTML) with exit codes for missing/stale keys
- Integration tests covering the scan → diff → stale pipeline
