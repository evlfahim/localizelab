import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildReport, renderHtml } from '../src/report.js';

const execFileAsync = promisify(execFile);

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'localize-report-'));
  await mkdir(join(dir, 'locales'), { recursive: true });
  await writeFile(join(dir, 'locales', 'en.json'), JSON.stringify({ greeting: 'Hello {name}', unused: 'x' }, null, 2));
  await writeFile(join(dir, 'locales', 'de.json'), JSON.stringify({ greeting: 'Hallo' }, null, 2));
  await writeFile(join(dir, 'app.js'), "import { t } from './i18n';\nt('greeting');\n");
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('buildReport', () => {
  it('reports missing keys, unused keys, placeholder mismatch', async () => {
    const r = await buildReport(dir);
    expect(r.summary.errors).toBeGreaterThan(0);
    expect(r.issues.some((i) => i.type === 'missing' && i.key === 'unused')).toBe(true);
    expect(r.issues.some((i) => i.type === 'unused' && i.key === 'unused')).toBe(true);
    expect(r.issues.some((i) => i.type === 'placeholder' && i.key === 'greeting')).toBe(true);
    expect(r.summary.pass).toBe(false);
  });

  it('passes when no errors', async () => {
    await writeFile(join(dir, 'locales', 'de.json'), JSON.stringify({ greeting: 'Hallo {name}', unused: 'x' }, null, 2));
    await writeFile(join(dir, 'app.js'), "import { t } from './i18n';\nt('greeting');\nt('unused');\n");
    const r = await buildReport(dir);
    expect(r.summary.errors).toBe(0);
    expect(r.summary.pass).toBe(true);
  });

  it('renders HTML with issues', async () => {
    const r = await buildReport(dir);
    const html = renderHtml(r);
    expect(html).toContain('LocalizeLab Health Report');
    expect(html).toContain('greeting');
    expect(html).toContain('FAIL');
  });

  it('detects changed values since HEAD in a git repo', async () => {
    await execFileAsync('git', ['init'], { cwd: dir });
    await execFileAsync('git', ['add', '.'], { cwd: dir });
    await execFileAsync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-m', 'init'], { cwd: dir });
    await writeFile(join(dir, 'locales', 'de.json'), JSON.stringify({ greeting: 'Hallo {name}', unused: 'x' }, null, 2));
    const r = await buildReport(dir);
    expect(r.gitAvailable).toBe(true);
    expect(r.issues.some((i) => i.type === 'changed' && i.locale === 'locales/de')).toBe(true);
  });
});
