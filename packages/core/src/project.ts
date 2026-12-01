import { join, relative } from 'node:path';
import { scanProject } from './scanner.js';
import { diffLocales } from './diff.js';
import { analyzeStale, findLocaleFiles } from './stale.js';
import { loadLocaleFile, saveLocaleFile, setValue, getValue } from './locale.js';
import type { LocaleData } from './locale.js';

export interface LoadedLocale {
  name: string;
  path: string; // relative to root
  format: LocaleData['format'];
  entries: LocaleData['entries'];
}

export interface ProjectState {
  root: string;
  sourceLocale?: string;
  scan: { keys: string[]; usages: { key: string; file: string; line: number }[]; files: string[] };
  locales: LoadedLocale[];
  diff: ReturnType<typeof diffLocales> | undefined;
  stale: Awaited<ReturnType<typeof analyzeStale>>;
}

export function pickSourceLocale(names: string[]): string | undefined {
  const pref = names.find((n) => /(^|\/)en(-|\.|$)/i.test(n));
  return pref ?? names[0];
}

export async function loadLocales(rootDir: string): Promise<{ locales: Record<string, LocaleData>; files: { name: string; path: string }[] }> {
  const found = await findLocaleFiles(rootDir);
  const locales: Record<string, LocaleData> = {};
  const files: { name: string; path: string }[] = [];
  for (const f of found) {
    const abs = f.startsWith('/') ? f : join(rootDir, f);
    const rel = relative(rootDir, abs);
    const name = rel.replace(/\.[^.]+$/, '').replace(/[\\/]/g, '/');
    locales[name] = await loadLocaleFile(abs);
    files.push({ name, path: rel });
  }
  return { locales, files };
}

export async function loadProjectState(rootDir: string, sourceLocale?: string): Promise<ProjectState> {
  const [scan, { locales, files }] = await Promise.all([scanProject(rootDir), loadLocales(rootDir)]);
  const names = Object.keys(locales);
  const source = sourceLocale ?? pickSourceLocale(names);
  const diff = names.length > 0 ? diffLocales(locales, source) : undefined;
  const stale = await analyzeStale(rootDir, { sourceLocale: source });
  const loaded: LoadedLocale[] = files.map((f) => ({
    name: f.name,
    path: f.path,
    format: locales[f.name].format,
    entries: locales[f.name].entries,
  }));
  return {
    root: rootDir,
    sourceLocale: source,
    scan: { keys: scan.keys, usages: scan.usages, files: scan.files },
    locales: loaded,
    diff,
    stale,
  };
}

export async function setLocaleValue(rootDir: string, localeName: string, key: string, value: string): Promise<ProjectState> {
  const { files } = await loadLocales(rootDir);
  const file = files.find((f) => f.name === localeName);
  if (!file) throw new Error(`Locale "${localeName}" not found`);
  const abs = join(rootDir, file.path);
  const data = await loadLocaleFile(abs);
  const next = setValue(data, key, value);
  await saveLocaleFile(abs, next);
  return loadProjectState(rootDir);
}

export async function deleteLocaleValue(rootDir: string, localeName: string, key: string): Promise<ProjectState> {
  const { files } = await loadLocales(rootDir);
  const file = files.find((f) => f.name === localeName);
  if (!file) throw new Error(`Locale "${localeName}" not found`);
  const abs = join(rootDir, file.path);
  const data = await loadLocaleFile(abs);
  const next = { ...data, entries: data.entries.filter((e) => e.key !== key) };
  await saveLocaleFile(abs, next);
  return loadProjectState(rootDir);
}

export { getValue };
