import { describe, it, expect } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { suggestTranslation, OfflineProvider, applyGlossary, preservePlaceholders, loadGlossary, glossaryFor, LocalLLMProvider } from '../src/assist.js';

describe('assist', () => {
  it('offline provider applies glossary', async () => {
    const r = await suggestTranslation({ key: 'k', sourceText: 'Hello world', targetLocale: 'fr', glossary: { world: 'monde' } }, new OfflineProvider());
    expect(r.suggestion).toBe('Hello monde');
    expect(r.provider).toBe('offline');
  });

  it('preservePlaceholders falls back to source when placeholders missing', () => {
    const r = preservePlaceholders('Bonjour', 'Hello {name}');
    expect(r.fallback).toBe(true);
    expect(r.text).toBe('Hello {name}');
    expect(r.missing).toContain('name');
  });

  it('preservePlaceholders keeps suggestion when placeholders present', () => {
    const r = preservePlaceholders('Bonjour {name}', 'Hello {name}');
    expect(r.fallback).toBe(false);
    expect(r.text).toBe('Bonjour {name}');
  });

  it('applyGlossary is case-insensitive', () => {
    expect(applyGlossary('Hello WORLD', { world: 'monde' })).toBe('Hello monde');
  });

  it('loadGlossary + glossaryFor handles per-locale glossary', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'assist-'));
    try {
      await writeFile(join(dir, 'glossary.json'), JSON.stringify({ fr: { world: 'monde' }, de: { world: 'welt' } }));
      const g = await loadGlossary(dir);
      expect(glossaryFor(g, 'fr')).toEqual({ world: 'monde' });
      expect(glossaryFor(g, 'fr-FR')).toEqual({ world: 'monde' });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('suggestTranslation falls back to offline when provider throws', async () => {
    const r = await suggestTranslation({ key: 'k', sourceText: 'Hello {name}', targetLocale: 'fr' }, { name: 'broken', translate: async () => { throw new Error('down'); } });
    expect(r.fallback).toBe(true);
    expect(r.suggestion).toContain('{name}');
  });

  it('LocalLLMProvider posts to endpoint', async () => {
    const calls: unknown[] = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url: any, init: any) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ response: 'Bonjour {name}' }), { status: 200 });
    };
    try {
      const p = new LocalLLMProvider('http://localhost:11434');
      const out = await p.translate({ key: 'k', sourceText: 'Hello {name}', targetLocale: 'fr' });
      expect(out).toBe('Bonjour {name}');
      expect(calls[0].url).toBe('http://localhost:11434/api/generate');
    } finally { globalThis.fetch = origFetch; }
  });
});

describe('offline suggest marking', () => {
  it('offline provider marks result untranslated with note', async () => {
    const r = await suggestTranslation({ key: 'k', sourceText: 'Hello world', targetLocale: 'fr', glossary: { world: 'monde' } }, new OfflineProvider());
    expect(r.untranslated).toBe(true);
    expect(r.note).toMatch(/offline/i);
  });
  it('provider failure marks untranslated with note', async () => {
    const r = await suggestTranslation({ key: 'k', sourceText: 'Hello', targetLocale: 'fr' }, { name: 'broken', translate: async () => { throw new Error('down'); } });
    expect(r.untranslated).toBe(true);
    expect(r.fallback).toBe(true);
    expect(r.note).toMatch(/provider failed/i);
  });
  it('real provider with placeholders intact is translated', async () => {
    const r = await suggestTranslation({ key: 'k', sourceText: 'Hello {name}', targetLocale: 'fr' }, { name: 'local-llm', translate: async () => 'Bonjour {name}' });
    expect(r.untranslated).toBe(false);
    expect(r.note).toBeUndefined();
  });
});
