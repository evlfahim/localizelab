export const VERSION = '0.1.0';

export { scanProject, scanSource } from './scanner.js';
export type { ScanResult, Usage } from './scanner.js';
export { diffLocales, extractPlaceholders, EXPANSION_THRESHOLD } from './diff.js';
export type { DiffResult, KeyDiff, DiffSummary, PlaceholderMismatch } from './diff.js';
export { parseLocale, writeLocale, loadLocaleFile, saveLocaleFile, getValue, setValue, detectFormat } from './locale.js';
export { analyzeStale, findLocaleFiles } from './stale.js';
export { loadProjectState, setLocaleValue, loadLocales, pickSourceLocale } from './project.js';
export type { ProjectState, LoadedLocale } from './project.js';
export { createLocalizeServer, startServer } from './server.js';
export type { StaleReport, UnusedKey, MissingKey, ChangedValue, StaleOptions } from './stale.js';
export type { LocaleData, LocaleEntry, LocaleFormat } from './locale.js';
export { deleteLocaleValue } from './project.js';
export { buildReport, renderHtml } from './report.js';
export type { HealthReport, ReportIssue, ReportOptions } from './report.js';
export { suggestTranslation, createProvider, OfflineProvider, LocalLLMProvider, applyGlossary, preservePlaceholders, loadGlossary, glossaryFor } from './assist.js';
export type { TranslationProvider, SuggestRequest, SuggestResult, Glossary, GlossaryEntry } from './assist.js';
