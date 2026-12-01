import { readdir, readFile } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { scanProject } from './scanner.js';
import { loadLocaleFile, parseLocale, detectFormat, getValue } from './locale.js';
import type { LocaleData } from './locale.js';

const execFileAsync = promisify(execFile);

export interface UnusedKey {
  key: string;
  locales: string[]; // locales containing the key
}

export interface MissingKey {
  key: string;
  missingIn: string[]; // locales missing the key
}

export interface ChangedValue {
  key: string;
  locale: string;
  oldValue: string | undefined;
  newValue: string | undefined;
}

export interface StaleReport {
  unusedKeys: UnusedKey[];
  missingKeys: MissingKey[];
  changedSinceSync: ChangedValue[];
  gitAvailable: boolean;
  summary: { unused: number; missing: number; changed: number };
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage']);
const LOCALE_EXTS = new Set(['.json', '.jsonc', '.json5', '.yaml', '.yml', '.properties', '.props', '.prop']);
const LOCALE_PATH_SEGMENTS = new Set(['locales', 'locale', 'i18n', 'lang', 'languages', 'translations', 'translation']);
const LOCALE_BASENAME = /^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})?\.(json|jsonc|json5|ya?ml|properties|props|prop)$/i;

async function walk(dir: string, out: string[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith('.') && e.name !== '.') {
      if (SKIP_DIRS.has(e.name)) continue;
    }
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      await walk(p, out);
    } else if (e.isFile() && LOCALE_EXTS.has(extname(e.name).toLowerCase())) {
      out.push(p);
    }
  }
}

export async function findLocaleFiles(rootDir: string): Promise<string[]> {
  const files: string[] = [];
  await walk(rootDir, files);
  return files
    .filter((f) => {
      const rel = relative(rootDir, f);
      const parts = rel.split(/[\\/]/);
      const base = parts[parts.length - 1];
      if (LOCALE_BASENAME.test(base)) return true;
      return parts.slice(0, -1).some((p) => LOCALE_PATH_SEGMENTS.has(p.toLowerCase()));
    })
    .sort();
}

async function gitAvailable(rootDir: string): Promise<boolean> {
  try {
    await execFileAsync('git', ['-C', rootDir, 'rev-parse', '--is-inside-work-tree']);
    return true;
  } catch {
    return false;
  }
}

async function gitTracked(rootDir: string, relPath: string): Promise<boolean> {
  try {
    await execFileAsync('git', ['-C', rootDir, 'ls-files', '--error-unmatch', '--', relPath]);
    return true;
  } catch {
    return false;
  }
}

async function gitShowFile(rootDir: string, relPath: string): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync('git', ['-C', rootDir, 'show', `HEAD:${relPath}`], { maxBuffer: 20 * 1024 * 1024 });
    return stdout;
  } catch {
    return undefined; // not committed yet or no HEAD
  }
}

export interface StaleOptions {
  localeFiles?: string[]; // explicit list (absolute or relative to rootDir)
  sourceLocale?: string; // locale used as reference for missing-key detection; default: first file
}

export async function analyzeStale(rootDir: string, options: StaleOptions = {}): Promise<StaleReport> {
  const files = options.localeFiles
    ? options.localeFiles.map((f) => (f.startsWith('/') ? f : join(rootDir, f)))
    : await findLocaleFiles(rootDir);

  const locales: Record<string, LocaleData> = {};
  const localeNames: string[] = [];
  for (const f of files) {
    const rel = relative(rootDir, f);
    const name = rel.replace(/\.[^.]+$/, '').replace(/[\\/]/g, '/');
    locales[name] = await loadLocaleFile(f);
    localeNames.push(name);
  }

  const scan = await scanProject(rootDir);
  const usedKeys = new Set(scan.keys);

  // unused keys: present in any locale but not used in code
  const allLocaleKeys = new Map<string, string[]>();
  for (const name of localeNames) {
    for (const e of locales[name].entries) {
      const arr = allLocaleKeys.get(e.key) ?? [];
      arr.push(name);
      allLocaleKeys.set(e.key, arr);
    }
  }
  const unusedKeys: UnusedKey[] = [];
  for (const [key, names] of allLocaleKeys) {
    if (!usedKeys.has(key)) unusedKeys.push({ key, locales: names });
  }
  unusedKeys.sort((a, b) => a.key.localeCompare(b.key));

  // missing keys: keys used in code (or present in source locale) missing from some locales
  const source = options.sourceLocale ?? localeNames[0];
  const referenceKeys = new Set<string>(usedKeys);
  if (source && locales[source]) {
    for (const e of locales[source].entries) referenceKeys.add(e.key);
  }
  const missingKeys: MissingKey[] = [];
  for (const key of [...referenceKeys].sort()) {
    const missingIn = localeNames.filter((n) => getValue(locales[n], key) === undefined);
    if (missingIn.length > 0) missingKeys.push({ key, missingIn });
  }

  // changed since last sync (git-aware): compare current values vs HEAD
  const git = await gitAvailable(rootDir);
  const changedSinceSync: ChangedValue[] = [];
  if (git) {
    for (const f of files) {
      const rel = relative(rootDir, f);
      const name = rel.replace(/\.[^.]+$/, '').replace(/[\\/]/g, '/');
      if (!(await gitTracked(rootDir, rel))) continue; // untracked: no baseline, report nothing
      const committed = await gitShowFile(rootDir, rel);
      const committedData: LocaleData | undefined = committed !== undefined
        ? parseLocale(committed, detectFormat(f))
        : undefined;
      const current = locales[name];
      const committedMap = new Map((committedData?.entries ?? []).map((e) => [e.key, e.value]));
      const currentMap = new Map(current.entries.map((e) => [e.key, e.value]));
      const allKeys = new Set([...committedMap.keys(), ...currentMap.keys()]);
      for (const key of allKeys) {
        const oldV = committedMap.get(key);
        const newV = currentMap.get(key);
        if (oldV !== newV) changedSinceSync.push({ key, locale: name, oldValue: oldV, newValue: newV });
      }
    }
    changedSinceSync.sort((a, b) => a.key.localeCompare(b.key) || a.locale.localeCompare(b.locale));
  }

  return {
    unusedKeys,
    missingKeys,
    changedSinceSync,
    gitAvailable: git,
    summary: { unused: unusedKeys.length, missing: missingKeys.length, changed: changedSinceSync.length },
  };
}
