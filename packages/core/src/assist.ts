import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { extractPlaceholders } from './diff.js';

export interface GlossaryEntry { term: string; translation: string }

// glossary.json at project root: either flat { "term": "translation" } or per-locale { "fr": { "term": "translation" } }
export type Glossary = Record<string, string> | Record<string, Record<string, string>>;

export interface SuggestRequest {
  key: string;
  sourceText: string;
  targetLocale: string;
  glossary?: Record<string, string>;
}

export interface SuggestResult {
  key: string;
  locale: string;
  suggestion: string;
  provider: string;
  fallback: boolean;
  untranslated: boolean;
  note?: string;
  missingPlaceholders: string[];
}

export interface TranslationProvider {
  name: string;
  translate(req: SuggestRequest): Promise<string>;
}

export function applyGlossary(text: string, glossary: Record<string, string>): string {
  let out = text;
  for (const [term, translation] of Object.entries(glossary)) {
    if (!term) continue;
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, translation);
  }
  return out;
}

export function preservePlaceholders(suggestion: string, sourceText: string): { text: string; missing: string[]; fallback: boolean } {
  const src = extractPlaceholders(sourceText);
  const missing = src.filter((p) => !extractPlaceholders(suggestion).includes(p));
  if (missing.length === 0) return { text: suggestion, missing: [], fallback: false };
  // Fall back to source text so placeholders are never silently dropped
  return { text: sourceText, missing: [...new Set(missing)], fallback: true };
}

export class OfflineProvider implements TranslationProvider {
  name = 'offline';
  async translate(req: SuggestRequest): Promise<string> {
    // Deterministic offline assist: glossary-applied source text.
    return applyGlossary(req.sourceText, req.glossary ?? {});
  }
}

export class LocalLLMProvider implements TranslationProvider {
  name = 'local-llm';
  constructor(private endpoint: string, private model?: string) {}
  async translate(req: SuggestRequest): Promise<string> {
    const glossaryBlock = req.glossary && Object.keys(req.glossary).length
      ? `\nGlossary:\n${Object.entries(req.glossary).map(([t, tr]) => `- ${t} => ${tr}`).join('\n')}`
      : '';
    const prompt = `Translate the following UI string into "${req.targetLocale}". Keep all placeholders ({name}, %s, etc.) exactly as-is. Return only the translation, no quotes.\n\nSource: ${req.sourceText}${glossaryBlock}`;
    const res = await fetch(`${this.endpoint.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model ?? 'llama3', prompt, stream: false }),
    });
    if (!res.ok) throw new Error(`Local LLM endpoint returned ${res.status}`);
    const data = await res.json() as { response?: string };
    const text = (data.response ?? '').trim();
    if (!text) throw new Error('Local LLM returned empty response');
    return text;
  }
}

export async function loadGlossary(rootDir: string): Promise<Record<string, string> | Record<string, Record<string, string>> | undefined> {
  try {
    const raw = await readFile(join(rootDir, 'glossary.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function glossaryFor(glossary: Glossary | undefined, locale: string): Record<string, string> {
  if (!glossary) return {};
  const first = Object.values(glossary)[0];
  if (first && typeof first === 'object' && !Array.isArray(first)) {
    const perLocale = glossary as Record<string, Record<string, string>>;
    return perLocale[locale] ?? perLocale[locale.split('-')[0]] ?? {};
  }
  return glossary as Record<string, string>;
}

export function createProvider(env: NodeJS.ProcessEnv = process.env): TranslationProvider {
  const endpoint = env.LOCALIZE_LLM_ENDPOINT;
  if (endpoint) return new LocalLLMProvider(endpoint, env.LOCALIZE_LLM_MODEL);
  return new OfflineProvider();
}

export async function suggestTranslation(
  req: { key: string; sourceText: string; targetLocale: string; glossary?: Record<string, string> },
  provider: TranslationProvider = createProvider(),
): Promise<SuggestResult> {
  let raw: string;
  let fallback = false;
  const isOffline = provider.name === 'offline';
  try {
    raw = await provider.translate(req);
  } catch {
    raw = await new OfflineProvider().translate(req);
    fallback = true;
  }
  const { text, missing, fallback: phFallback } = preservePlaceholders(raw, req.sourceText);
  const untranslated = isOffline || fallback || phFallback;
  const note = isOffline
    ? 'Offline provider: source text returned (glossary applied); not a real translation. Set LOCALIZE_LLM_ENDPOINT for real translation.'
    : fallback
      ? 'Provider failed; offline fallback used (source text, glossary applied).'
      : phFallback
        ? 'Placeholder check failed; source text returned.'
        : undefined;
  return {
    key: req.key,
    locale: req.targetLocale,
    suggestion: text,
    provider: provider.name,
    fallback: fallback || phFallback,
    untranslated,
    note,
    missingPlaceholders: missing,
  };
}
