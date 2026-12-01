#!/usr/bin/env node
import { VERSION } from './index.js';
import { scanProject } from './scanner.js';
import { diffLocales } from './diff.js';
import { analyzeStale, findLocaleFiles } from './stale.js';
import { loadLocaleFile } from './locale.js';
import { startServer } from './server.js';
import { suggestTranslation, loadGlossary, glossaryFor, createProvider } from './assist.js';
import { relative, join } from 'node:path';

const args = process.argv.slice(2);
const cmd = args[0];

function parseFlags(rest: string[]): { positional: string[]; flags: Record<string, string | boolean> } {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq >= 0) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else if (i + 1 < rest.length && !rest[i + 1].startsWith('--')) {
        flags[a.slice(2)] = rest[++i];
      } else {
        flags[a.slice(2)] = true;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function pickSource(locales: Record<string, unknown>): string | undefined {
  const names = Object.keys(locales);
  const pref = names.find((n) => /(^|\/)en(-|\.|$)/i.test(n));
  return pref ?? names[0];
}

async function loadLocales(rootDir: string, files?: string[]) {
  const found = files ?? await findLocaleFiles(rootDir);
  const locales: Record<string, import('./locale.js').LocaleData> = {};
  for (const f of found) {
    const abs = f.startsWith('/') ? f : join(rootDir, f);
    const rel = relative(rootDir, abs);
    const name = rel.replace(/\.[^.]+$/, '').replace(/[\\/]/g, '/');
    locales[name] = await loadLocaleFile(abs);
  }
  return locales;
}

function printJson(obj: unknown) {
  console.log(JSON.stringify(obj, null, 2));
}

if (cmd === '--version' || cmd === '-v') {
  console.log(VERSION);
} else if (cmd === '--help' || cmd === '-h' || !cmd) {
  console.log('localize - local-first i18n workbench');
  console.log('Usage: localize <command> [options]');
  console.log('Commands:');
  console.log('  scan   <dir>                 Extract translation keys and usages (JSON)');
  console.log('  diff   <dir> [--source <l>]  Compare locales (JSON)');
  console.log('  stale  <dir> [--source <l>]  Flag unused/missing/changed keys (JSON)');
  console.log('  report <dir> [--source <l>]  Combined health report (JSON)');
  console.log('  suggest <dir> <key> <locale> [--source-text <t>]  Suggest a translation (JSON)');
} else if (cmd === 'scan') {
  const { positional } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  printJson(await scanProject(dir));
} else if (cmd === 'diff') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  const locales = await loadLocales(dir);
  const source = typeof flags.source === 'string' ? flags.source : pickSource(locales);
  printJson(diffLocales(locales, source));
} else if (cmd === 'stale') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  const locales = await loadLocales(dir);
  const source = typeof flags.source === 'string' ? flags.source : pickSource(locales);
  printJson(await analyzeStale(dir, { sourceLocale: source }));
} else if (cmd === 'report') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  const [scan, locales] = await Promise.all([scanProject(dir), loadLocales(dir)]);
  const source = typeof flags.source === 'string' ? flags.source : pickSource(locales);
  const stale = await analyzeStale(dir, { sourceLocale: source });
  const diff = Object.keys(locales).length > 0 ? diffLocales(locales, source) : undefined;
  printJson({
    generatedAt: new Date().toISOString(),
    root: dir,
    scan: { keys: scan.keys.length, usages: scan.usages.length, files: scan.files.length },
    diff: diff?.summary,
    stale: stale.summary,
    gitAvailable: stale.gitAvailable,
    unusedKeys: stale.unusedKeys,
    missingKeys: stale.missingKeys,
    changedSinceSync: stale.changedSinceSync,
  });
} else if (cmd === 'suggest') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  const key = positional[1];
  const locale = positional[2];
  if (!key || !locale) { console.error('Usage: localize suggest <dir> <key> <locale> [--source-text <t>]'); process.exit(1); }
  const locales = await loadLocales(dir);
  const sourceName = typeof flags.source === 'string' ? flags.source : pickSource(locales);
  const srcText = typeof flags['source-text'] === 'string' ? flags['source-text'] as string : (sourceName ? locales[sourceName]?.entries.find((e: { key: string; value: string }) => e.key === key)?.value : undefined) ?? '';
  const glossary = await loadGlossary(dir);
  const result = await suggestTranslation({ key, sourceText: srcText, targetLocale: locale, glossary: glossaryFor(glossary, locale) }, createProvider());
  printJson(result);
} else if (cmd === 'serve') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  const port = typeof flags.port === 'string' ? parseInt(flags.port, 10) : 4317;
  const { port: actual } = await startServer(dir, port);
  console.log(`LocalizeLab API serving ${dir} on http://127.0.0.1:${actual}`);
  // keep process alive
  await new Promise(() => {});
} else {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}
