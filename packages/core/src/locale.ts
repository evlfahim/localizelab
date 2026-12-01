import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parse as parseJsonc, printParseErrorCode } from 'jsonc-parser';
import YAML from 'yaml';

export type LocaleFormat = 'json' | 'jsonc' | 'yaml' | 'properties';

export interface LocaleEntry {
  key: string;
  value: string;
  comment?: string;
}

export interface LocaleData {
  format: LocaleFormat;
  entries: LocaleEntry[];
}

export function detectFormat(filePath: string): LocaleFormat {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.json') return 'json';
  if (ext === '.jsonc' || ext === '.json5') return 'jsonc';
  if (ext === '.yaml' || ext === '.yml') return 'yaml';
  if (ext === '.properties' || ext === '.props' || ext === '.prop') return 'properties';
  throw new Error(`Unsupported locale file extension: ${ext}`);
}

function flatten(obj: unknown, prefix: string, out: LocaleEntry[]): void {
  if (obj === null || typeof obj !== 'object') return;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      flatten(v, key, out);
    } else {
      out.push({ key, value: v === null || v === undefined ? '' : String(v) });
    }
  }
}

function unflatten(entries: LocaleEntry[]): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const e of entries) {
    const parts = e.key.split('.');
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (typeof cur[p] !== 'object' || cur[p] === null || Array.isArray(cur[p])) cur[p] = {};
      cur = cur[p] as Record<string, unknown>;
    }
    cur[parts[parts.length - 1]] = e.value;
  }
  return root;
}

function parseJsonLike(content: string, format: 'json' | 'jsonc'): LocaleEntry[] {
  const errors: import('jsonc-parser').ParseError[] = [];
  const parsed = parseJsonc(content, errors, { allowTrailingComma: true, disallowComments: format === 'json' });
  if (errors.length > 0) {
    throw new Error(`Invalid ${format}: ${printParseErrorCode(errors[0].error)} at offset ${errors[0].offset}`);
  }
  const entries: LocaleEntry[] = [];
  flatten(parsed, '', entries);
  return entries;
}

function parseYaml(content: string): LocaleEntry[] {
  const parsed = YAML.parse(content);
  const entries: LocaleEntry[] = [];
  flatten(parsed, '', entries);
  return entries;
}

function unescapePropertiesValue(s: string): string {
  return s.replace(/\\(.)/g, (_, c: string) => {
    switch (c) {
      case 'n': return '\n';
      case 't': return '\t';
      case 'r': return '\r';
      case 'u': return c; // keep simple; \uXXXX not fully supported
      default: return c;
    }
  });
}

function escapePropertiesValue(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r');
}

function parseProperties(content: string): LocaleEntry[] {
  const entries: LocaleEntry[] = [];
  let pendingComment: string | undefined;
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (trimmed === '') { pendingComment = undefined; continue; }
    if (trimmed.startsWith('#') || trimmed.startsWith('!')) {
      pendingComment = trimmed.replace(/^[#!]\s?/, '');
      continue;
    }
    const m = raw.match(/^([^:=#\s][^:=#]*|[^:=#]+?)(?:\s*([:=])\s*|\s+)(.*)$/);
    // simpler: find first unescaped : or =
    let idx = -1;
    let esc = false;
    for (let j = 0; j < raw.length; j++) {
      const ch = raw[j];
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === ':' || ch === '=') { idx = j; break; }
      if (ch === '#' && (j === 0 || raw[j - 1] === ' ' || raw[j - 1] === '\t')) { idx = j; break; }
    }
    if (idx === -1) continue;
    const key = raw.slice(0, idx).trim().replace(/\\(.)/g, '$1');
    let value = raw.slice(idx + 1).trim();
    // strip trailing comment
    let vIdx = -1; let vEsc = false;
    for (let j = 0; j < value.length; j++) {
      const ch = value[j];
      if (vEsc) { vEsc = false; continue; }
      if (ch === '\\') { vEsc = true; continue; }
      if (ch === '#' || ch === '!') { vIdx = j; break; }
    }
    if (vIdx !== -1) value = value.slice(0, vIdx).trimEnd();
    entries.push({ key, value: unescapePropertiesValue(value), comment: pendingComment });
    pendingComment = undefined;
  }
  return entries;
}

export function parseLocale(content: string, format: LocaleFormat): LocaleData {
  let entries: LocaleEntry[];
  if (format === 'json' || format === 'jsonc') entries = parseJsonLike(content, format);
  else if (format === 'yaml') entries = parseYaml(content);
  else entries = parseProperties(content);
  return { format, entries };
}

function writeJsonLike(data: LocaleData): string {
  return JSON.stringify(unflatten(data.entries), null, 2) + '\n';
}

function writeYaml(data: LocaleData): string {
  return YAML.stringify(unflatten(data.entries), { indent: 2 });
}

function writeProperties(data: LocaleData): string {
  const lines: string[] = [];
  for (const e of data.entries) {
    if (e.comment) lines.push(`# ${e.comment}`);
    lines.push(`${e.key}=${escapePropertiesValue(e.value)}`);
  }
  return lines.join('\n') + (lines.length ? '\n' : '');
}

export function writeLocale(data: LocaleData): string {
  if (data.format === 'json' || data.format === 'jsonc') return writeJsonLike(data);
  if (data.format === 'yaml') return writeYaml(data);
  return writeProperties(data);
}

export async function loadLocaleFile(path: string): Promise<LocaleData> {
  const format = detectFormat(path);
  const content = await readFile(path, 'utf8');
  return parseLocale(content, format);
}

export async function saveLocaleFile(path: string, data: LocaleData): Promise<void> {
  await writeFile(path, writeLocale(data), 'utf8');
}

export function getValue(data: LocaleData, key: string): string | undefined {
  return data.entries.find((e) => e.key === key)?.value;
}

export function setValue(data: LocaleData, key: string, value: string): LocaleData {
  const entries = [...data.entries];
  const idx = entries.findIndex((e) => e.key === key);
  if (idx >= 0) entries[idx] = { ...entries[idx], value };
  else entries.push({ key, value });
  return { ...data, entries };
}
