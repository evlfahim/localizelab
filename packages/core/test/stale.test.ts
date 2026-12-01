import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { analyzeStale, findLocaleFiles } from '../src/stale.js';

const execFileAsync = promisify(execFile);

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'localize-stale-'));
  await mkdir(join(dir, 'locales'), { recursive: true });
  await writeFile(join(dir, 'locales', 'en.json'), JSON.stringify({ greeting: 'Hello', unused: 'Old', shared: 'Shared' }, null, 2));
  await writeFile(join(dir, 'locales', 'fr.json'), JSON.stringify({ greeting: 'Bonjour', shared: 'Partagé' }, null, 2));
  await writeFile(join(dir, 'app.ts'), `import { t } from './i18n';\nt('greeting');\nt('shared');\n`);
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('findLocaleFiles', () => {
  it('finds locale files', async () => {
    const files = await findLocaleFiles(dir);
    expect(files.map((f) => f.split('/').pop()).sort()).toEqual(['en.json', 'fr.json']);
  });
});

describe('analyzeStale', () => {
  it('flags unused keys and missing keys', async () => {
    const report = await analyzeStale(dir);
    expect(report.unusedKeys.map((u) => u.key)).toContain('unused');
    expect(report.unusedKeys.map((u) => u.key)).not.toContain('greeting');
    const missing = report.missingKeys.find((m) => m.key === 'unused');
    // 'unused' is in en but not fr; it's unused in code but present in source locale
    expect(missing).toBeDefined();
    expect(missing!.missingIn).toContain('locales/fr');
    const greeting = report.missingKeys.find((m) => m.key === 'greeting');
    expect(greeting).toBeUndefined();
  });

  it('detects changed values since HEAD in a git repo', async () => {
    await execFileAsync('git', ['init', '-q'], { cwd: dir });
    await execFileAsync('git', ['add', '.'], { cwd: dir });
    await execFileAsync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'init'], { cwd: dir });
    // modify fr.json
    await writeFile(join(dir, 'locales', 'fr.json'), JSON.stringify({ greeting: 'Salut', shared: 'Partagé' }, null, 2));
    const report = await analyzeStale(dir);
    expect(report.gitAvailable).toBe(true);
    const changed = report.changedSinceSync.find((c) => c.key === 'greeting' && c.locale === 'locales/fr');
    expect(changed).toBeDefined();
    expect(changed!.oldValue).toBe('Bonjour');
    expect(changed!.newValue).toBe('Salut');
  });

  it('reports nothing for untracked locale files', async () => {
    await execFileAsync('git', ['init', '-q'], { cwd: dir });
    await execFileAsync('git', ['add', 'app.ts'], { cwd: dir });
    await execFileAsync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'init'], { cwd: dir });
    const report = await analyzeStale(dir);
    expect(report.gitAvailable).toBe(true);
    expect(report.changedSinceSync).toEqual([]);
  });

  it('reports gitAvailable=false outside a repo', async () => {
    const report = await analyzeStale(dir);
    expect(report.gitAvailable).toBe(false);
    expect(report.changedSinceSync).toEqual([]);
  });
});
