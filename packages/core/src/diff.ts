import type { LocaleData } from './locale.js';

export interface PlaceholderMismatch {
  missing: string[]; // placeholders in source but not in translation
  extra: string[];   // placeholders in translation but not in source
}

export interface KeyDiff {
  key: string;
  values: Record<string, string | undefined>;
  missing: string[];
  placeholderMismatch: Record<string, PlaceholderMismatch>;
  expansionRatio: Record<string, number>;
  expansionRisk: string[]; // locales flagged
}

export interface DiffSummary {
  totalKeys: number;
  missingKeys: number;
  placeholderMismatchKeys: number;
  expansionRiskKeys: number;
}

export interface DiffResult {
  sourceLocale: string;
  locales: string[];
  keys: KeyDiff[];
  summary: DiffSummary;
}

// Matches {name}, {{name}}, ${name}, %s, %d, %i, %f, %1$s, %2$d, %n$s
const PLACEHOLDER_RE = /\{\{?([^{}]+)\}?\}|\$\{([^}]+)\}|%(?:\d+\$)?[sdfi]/g;

export function extractPlaceholders(value: string): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  PLACEHOLDER_RE.lastIndex = 0;
  while ((m = PLACEHOLDER_RE.exec(value)) !== null) {
    const p = m[1] ?? m[2] ?? m[0];
    out.push(p.trim());
  }
  return out;
}

function diffPlaceholders(source: string, target: string): PlaceholderMismatch {
  const src = extractPlaceholders(source);
  const tgt = extractPlaceholders(target);
  const missing = src.filter((p) => !tgt.includes(p));
  const extra = tgt.filter((p) => !src.includes(p));
  return { missing: [...new Set(missing)], extra: [...new Set(extra)] };
}

export const EXPANSION_THRESHOLD = 1.5;

export function diffLocales(
  locales: Record<string, LocaleData>,
  sourceLocale?: string,
  expansionThreshold = EXPANSION_THRESHOLD,
): DiffResult {
  const localeNames = Object.keys(locales);
  if (localeNames.length === 0) throw new Error('No locales provided');
  const source = sourceLocale ?? localeNames[0];
  if (!locales[source]) throw new Error(`Source locale "${source}" not found`);

  const sourceData = locales[source];
  const sourceValues = new Map(sourceData.entries.map((e) => [e.key, e.value]));

  const allKeys = new Set<string>(sourceData.entries.map((e) => e.key));
  for (const name of localeNames) {
    for (const e of locales[name].entries) allKeys.add(e.key);
  }

  const keys: KeyDiff[] = [];
  for (const key of [...allKeys].sort()) {
    const values: Record<string, string | undefined> = {};
    for (const name of localeNames) {
      values[name] = locales[name].entries.find((e) => e.key === key)?.value;
    }
    const missing = localeNames.filter((n) => values[n] === undefined);
    const srcVal = sourceValues.get(key);
    const placeholderMismatch: Record<string, PlaceholderMismatch> = {};
    const expansionRatio: Record<string, number> = {};
    const expansionRisk: string[] = [];
    if (srcVal !== undefined) {
      const srcLen = srcVal.length;
      for (const name of localeNames) {
        const v = values[name];
        if (v === undefined) continue;
        const pm = diffPlaceholders(srcVal, v);
        if (pm.missing.length || pm.extra.length) placeholderMismatch[name] = pm;
        if (srcLen > 0) {
          const ratio = v.length / srcLen;
          expansionRatio[name] = Math.round(ratio * 100) / 100;
          if (ratio > expansionThreshold) expansionRisk.push(name);
        }
      }
    }
    keys.push({ key, values, missing, placeholderMismatch, expansionRatio, expansionRisk });
  }

  const summary: DiffSummary = {
    totalKeys: keys.length,
    missingKeys: keys.filter((k) => k.missing.length > 0).length,
    placeholderMismatchKeys: keys.filter((k) => Object.keys(k.placeholderMismatch).length > 0).length,
    expansionRiskKeys: keys.filter((k) => k.expansionRisk.length > 0).length,
  };

  return { sourceLocale: source, locales: localeNames, keys, summary };
}
