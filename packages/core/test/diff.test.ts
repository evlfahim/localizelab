import { describe, it, expect } from 'vitest';
import { diffLocales, extractPlaceholders } from '../src/diff.js';
import { parseLocale } from '../src/locale.js';

describe('extractPlaceholders', () => {
  it('extracts mustache, brace, dollar-brace and printf placeholders', () => {
    expect(extractPlaceholders('Hello {name}')).toEqual(['name']);
    expect(extractPlaceholders('Hello {{name}}')).toEqual(['name']);
    expect(extractPlaceholders('Hi ${user}')).toEqual(['user']);
    expect(extractPlaceholders('%s and %d')).toEqual(['%s', '%d']);
  });
});

describe('diffLocales', () => {
  it('detects missing keys and placeholder mismatch', () => {
    const en = parseLocale('{"greet":"Hello {name}","bye":"Bye"}', 'json');
    const de = parseLocale('{"greet":"Hallo"}', 'json');
    const r = diffLocales({ en, de }, 'en');
    const greet = r.keys.find(k => k.key === 'greet')!;
    expect(greet.missing).toEqual([]);
    expect(greet.placeholderMismatch.de.missing).toEqual(['name']);
    const bye = r.keys.find(k => k.key === 'bye')!;
    expect(bye.missing).toEqual(['de']);
    expect(r.summary.missingKeys).toBe(1);
  });

  it('flags expansion risk', () => {
    const en = parseLocale('{"a":"Hi"}', 'json');
    const de = parseLocale('{"a":"Hallo zusammen, wie geht es Ihnen heute?"}', 'json');
    const r = diffLocales({ en, de }, 'en');
    expect(r.keys[0].expansionRisk).toContain('de');
  });
});
