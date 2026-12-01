import { scanProject } from './scanner.js';
import { diffLocales } from './diff.js';
import { analyzeStale, findLocaleFiles } from './stale.js';
import { loadLocaleFile } from './locale.js';
import { join, relative } from 'node:path';
import type { LocaleData } from './locale.js';

export interface ReportOptions {
  sourceLocale?: string;
  localeFiles?: string[];
}

export interface ReportIssue {
  type: 'missing' | 'unused' | 'changed' | 'placeholder' | 'expansion';
  severity: 'error' | 'warning';
  key?: string;
  locale?: string;
  message: string;
}

export interface HealthReport {
  generatedAt: string;
  root: string;
  sourceLocale?: string;
  scan: { keys: number; usages: number; files: number };
  diff?: {
    totalKeys: number;
    missingKeys: number;
    placeholderMismatchKeys: number;
    expansionRiskKeys: number;
  };
  stale: { unused: number; missing: number; changed: number };
  gitAvailable: boolean;
  issues: ReportIssue[];
  summary: { errors: number; warnings: number; pass: boolean };
}

function pickSource(names: string[]): string | undefined {
  const pref = names.find((n) => /(^|\/)en(-|\.|$)/i.test(n));
  return pref ?? names[0];
}

export async function buildReport(rootDir: string, options: ReportOptions = {}): Promise<HealthReport> {
  const files = options.localeFiles ?? await findLocaleFiles(rootDir);
  const locales: Record<string, LocaleData> = {};
  for (const f of files) {
    const abs = f.startsWith('/') ? f : join(rootDir, f);
    const rel = relative(rootDir, abs);
    const name = rel.replace(/\.[^.]+$/, '').replace(/[\\/]/g, '/');
    locales[name] = await loadLocaleFile(abs);
  }
  const names = Object.keys(locales);
  const source = options.sourceLocale ?? pickSource(names);
  const [scan, stale] = await Promise.all([scanProject(rootDir), analyzeStale(rootDir, { sourceLocale: source, localeFiles: files })]);
  const diff = names.length > 0 ? diffLocales(locales, source) : undefined;

  const issues: ReportIssue[] = [];
  for (const m of stale.missingKeys) {
    issues.push({ type: 'missing', severity: 'error', key: m.key, message: `Missing in: ${m.missingIn.join(', ')}` });
  }
  for (const u of stale.unusedKeys) {
    issues.push({ type: 'unused', severity: 'warning', key: u.key, message: `Unused key (in: ${u.locales.join(', ')})` });
  }
  for (const c of stale.changedSinceSync) {
    issues.push({ type: 'changed', severity: 'warning', key: c.key, locale: c.locale, message: `Changed since HEAD (${c.locale})` });
  }
  if (diff) {
    for (const k of diff.keys) {
      for (const [locale, pm] of Object.entries(k.placeholderMismatch)) {
        issues.push({ type: 'placeholder', severity: 'error', key: k.key, locale, message: `Placeholder mismatch in ${locale}: missing ${pm.missing.join(',') || '-'}, extra ${pm.extra.join(',') || '-'}` });
      }
      for (const locale of k.expansionRisk) {
        issues.push({ type: 'expansion', severity: 'warning', key: k.key, locale, message: `Expansion risk in ${locale} (ratio ${k.expansionRatio[locale]})` });
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;

  return {
    generatedAt: new Date().toISOString(),
    root: rootDir,
    sourceLocale: source,
    scan: { keys: scan.keys.length, usages: scan.usages.length, files: scan.files.length },
    diff: diff?.summary,
    stale: stale.summary,
    gitAvailable: stale.gitAvailable,
    issues,
    summary: { errors, warnings, pass: errors === 0 },
  };
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderHtml(report: HealthReport): string {
  const rows = report.issues.map((i) => `<tr class="${i.severity}"><td>${i.severity.toUpperCase()}</td><td>${esc(i.type)}</td><td>${esc(i.key ?? '-')}</td><td>${esc(i.locale ?? '-')}</td><td>${esc(i.message)}</td></tr>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>LocalizeLab Health Report</title>
<style>
body{font-family:system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#1a1a1a}
h1{font-size:1.6rem} .badge{display:inline-block;padding:.15rem .6rem;border-radius:999px;font-size:.8rem;font-weight:600}
.pass{background:#dcfce7;color:#166534}.fail{background:#fee2e2;color:#991b1b}
table{width:100%;border-collapse:collapse;margin-top:1rem;font-size:.9rem}
th,td{text-align:left;padding:.4rem .5rem;border-bottom:1px solid #e5e7eb}
tr.error td:first-child{color:#b91c1c;font-weight:700}
tr.warning td:first-child{color:#b45309;font-weight:700}
.stats{display:flex;gap:1rem;flex-wrap:wrap;margin:1rem 0}
.stat{background:#f9fafb;border:1px solid #e5e7eb;border-radius:.5rem;padding:.75rem 1rem;min-width:120px}
.stat b{display:block;font-size:1.4rem}
</style></head><body>
<h1>LocalizeLab Health Report</h1>
<p>Generated ${esc(report.generatedAt)} · root <code>${esc(report.root)}</code> · source locale <code>${esc(report.sourceLocale ?? '-')}</code></p>
<p><span class="badge ${report.summary.pass ? 'pass' : 'fail'}">${report.summary.pass ? 'PASS' : 'FAIL'}</span></p>
<div class="stats">
<div class="stat"><b>${report.scan.keys}</b>keys</div>
<div class="stat"><b>${report.scan.usages}</b>usages</div>
<div class="stat"><b>${report.stale.missing}</b>missing</div>
<div class="stat"><b>${report.stale.unused}</b>unused</div>
<div class="stat"><b>${report.stale.changed}</b>changed</div>
<div class="stat"><b>${report.summary.errors}</b>errors</div>
<div class="stat"><b>${report.summary.warnings}</b>warnings</div>
</div>
<h2>Issues (${report.issues.length})</h2>
<table><thead><tr><th>Severity</th><th>Type</th><th>Key</th><th>Locale</th><th>Message</th></tr></thead><tbody>
${rows || '<tr><td colspan="5">No issues.</td></tr>'}
</tbody></table>
</body></html>
`;
}
