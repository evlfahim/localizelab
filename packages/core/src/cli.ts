#!/usr/bin/env node
import { VERSION } from './index.js';
import { scanProject } from './scanner.js';
import { diffLocales } from './diff.js';
import { analyzeStale, findLocaleFiles } from './stale.js';
import { loadLocaleFile } from './locale.js';
import { startServer } from './server.js';
import { suggestTranslation, loadGlossary, glossaryFor, createProvider } from './assist.js';
import { buildReport, renderHtml } from './report.js';
import { writeFile, stat } from 'node:fs/promises';
import { relative, join } from 'node:path';

const args = process.argv.slice(2);
const cmd = args[0];

async function assertValidDir(dir: string): Promise<void> {
  let st;
  try {
    st = await stat(dir);
  } catch {
    throw new Error(`directory not found: ${dir}`);
  }
  if (!st.isDirectory()) throw new Error(`not a directory: ${dir}`);
}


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

async function main() {
if (cmd === '--version' || cmd === '-v') {
  console.log(VERSION);
} else if (cmd === '--help' || cmd === '-h' || !cmd) {
  console.log('localize - local-first i18n workbench');
  console.log('Usage: localize <command> [options]');
  console.log('Commands:');
  console.log('  scan   <dir>                 Extract translation keys and usages (JSON)');
  console.log('  diff   <dir> [--source <l>]  Compare locales (JSON)');
  console.log('  stale  <dir> [--source <l>]  Flag unused/missing/changed keys (JSON)');
  console.log('  report <dir> [--source <l>] [--format json|html|both] [--out <file>] [--fail-on error|warning|never]  Health report (exit 1 on failure)');
  console.log('  suggest <dir> <key> <locale> [--source-text <t>]  Suggest a translation (JSON)');
  console.log('  serve   <dir> [--port <n>]   Start the local web API server (default port 4317)');
} else if (cmd === 'scan') {
  const { positional } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  await assertValidDir(dir);
  printJson(await scanProject(dir));
} else if (cmd === 'diff') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  await assertValidDir(dir);
  const locales = await loadLocales(dir);
  const source = typeof flags.source === 'string' ? flags.source : pickSource(locales);
  printJson(diffLocales(locales, source));
} else if (cmd === 'stale') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  await assertValidDir(dir);
  const locales = await loadLocales(dir);
  const source = typeof flags.source === 'string' ? flags.source : pickSource(locales);
  printJson(await analyzeStale(dir, { sourceLocale: source }));
} else if (cmd === 'report') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  await assertValidDir(dir);
  const format = typeof flags.format === 'string' ? flags.format : 'json';
  const out = typeof flags.out === 'string' ? flags.out : undefined;
  const failOn = typeof flags['fail-on'] === 'string' ? flags['fail-on'] : 'error';
  const report = await buildReport(dir, { sourceLocale: typeof flags.source === 'string' ? flags.source : undefined });
  if (format === 'html') {
    const html = renderHtml(report);
    if (out) { await writeFile(out, html); console.log(`Wrote HTML report to ${out}`); }
    else console.log(html);
  } else if (format === 'both') {
    const jsonOut = out ? out.replace(/\.html?$/i, '') + '.json' : join(dir, 'report.json');
    const htmlOut = out ?? join(dir, 'report.html');
    await writeFile(htmlOut, renderHtml(report));
    await writeFile(jsonOut, JSON.stringify(report, null, 2));
    console.log(`Wrote reports to ${htmlOut} and ${jsonOut}`);
  } else {
    printJson(report);
  }
  const errors = report.summary.errors;
  const warnings = report.summary.warnings;
  const fail = failOn === 'error' ? errors > 0 : failOn === 'warning' ? (errors > 0 || warnings > 0) : failOn === 'never' ? false : errors > 0;
  process.exit(fail ? 1 : 0);
} else if (cmd === 'suggest') {
  const { positional, flags } = parseFlags(args.slice(1));
  const dir = positional[0] ?? '.';
  await assertValidDir(dir);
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
  await assertValidDir(dir);
  const port = typeof flags.port === 'string' ? parseInt(flags.port, 10) : 4317;
  const { port: actual } = await startServer(dir, port);
  console.log(`LocalizeLab API serving ${dir} on http://127.0.0.1:${actual}`);
  // keep process alive
  await new Promise(() => {});
} else {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}
}

main().catch((err) => {
  console.error(`localize: error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
