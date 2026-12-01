import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { scanProject } from '../src/scanner.js';
import { diffLocales } from '../src/diff.js';
import { analyzeStale } from '../src/stale.js';
import { loadProjectState } from '../src/project.js';
import { loadLocaleFile } from '../src/locale.js';

const execFileAsync = promisify(execFile);

let dir: string;

async function git(...args: string[]) {
  await execFileAsync('git', ['-C', dir, ...args]);
}

async function writeFixture() {
  await mkdir(join(dir, 'locales'), { recursive: true });
  await mkdir(join(dir, 'src'), { recursive: true });
  await writeFile(join(dir, 'src', 'app.ts'), [
    "import { t } from './i18n';",
    "const a = t('greeting');",
    "const b = t('farewell');",
    "const c = t('welcome', { name: 'x' });",
    "",
  ].join('\n'));
  await writeFile(join(dir, 'locales', 'en.json'), JSON.stringify({
    greeting: 'Hello',
    farewell: 'Goodbye',
    welcome: 'Welcome {name}',
    unused_key: 'Never used',
  }, null, 2));
  await writeFile(join(dir, 'locales', 'de.json'), JSON.stringify({
    greeting: 'Hallo',
    farewell: 'Tschüss',
    welcome: 'Willkommen', // missing {name} placeholder
    unused_key: 'Nie benutzt',
  }, null, 2));
  await writeFile(join(dir, 'locales', 'fr.json'), JSON.stringify({
    greeting: 'Bonjour',
    welcome: 'Bienvenue {name}',
    unused_key: 'Jamais utilisé',
    // farewell missing
  }, null, 2));
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'loc-int-'));
  await writeFixture();
});

afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('scan -> diff -> stale pipeline', () => {
  it('scans keys with file:line usages', async () => {
    const scan = await scanProject(dir);
    expect(scan.keys.sort()).toEqual(['farewell', 'greeting', 'welcome']);
    const greeting = scan.usages.find(u => u.key === 'greeting')!;
    expect(greeting.file).toContain('app.ts');
    expect(greeting.line).toBe(2);
  });

  it('diffs locales against the source locale', async () => {
    const en = await loadLocaleFile(join(dir, 'locales', 'en.json'));
    const de = await loadLocaleFile(join(dir, 'locales', 'de.json'));
    const fr = await loadLocaleFile(join(dir, 'locales', 'fr.json'));
    const r = diffLocales({ 'locales/en': en, 'locales/de': de, 'locales/fr': fr }, 'locales/en');
    const welcome = r.keys.find(k => k.key === 'welcome')!;
    expect(welcome.placeholderMismatch['locales/de'].missing).toEqual(['name']);
    const farewell = r.keys.find(k => k.key === 'farewell')!;
    expect(farewell.missing).toEqual(['locales/fr']);
  });

  it('flags unused keys and missing keys per locale', async () => {
    const stale = await analyzeStale(dir, { sourceLocale: 'locales/en' });
    expect(stale.unusedKeys.map(u => u.key)).toContain('unused_key');
    const farewell = stale.missingKeys.find(m => m.key === 'farewell')!;
    expect(farewell.missingIn).toEqual(['locales/fr']);
    expect(stale.summary.unused).toBeGreaterThanOrEqual(1);
    expect(stale.summary.missing).toBeGreaterThanOrEqual(1);
  });

  it('detects values changed since last git sync', async () => {
    await git('init');
    await git('config', 'user.email', 'test@example.com');
    await git('config', 'user.name', 'Test');
    await git('add', '.');
    await git('commit', '-m', 'initial');
    // change a value after commit
    const enPath = join(dir, 'locales', 'en.json');
    const en = JSON.parse(await import('node:fs/promises').then(m => m.readFile(enPath, 'utf8')));
    en.greeting = 'Hi there';
    await writeFile(enPath, JSON.stringify(en, null, 2));
    const stale = await analyzeStale(dir, { sourceLocale: 'locales/en' });
    expect(stale.gitAvailable).toBe(true);
    const changed = stale.changedSinceSync.find(c => c.key === 'greeting' && c.locale === 'locales/en');
    expect(changed).toBeDefined();
    expect(changed!.oldValue).toBe('Hello');
    expect(changed!.newValue).toBe('Hi there');
  });

  it('loadProjectState aggregates scan, diff and stale', async () => {
    const state = await loadProjectState(dir);
    expect(state.sourceLocale).toBe('locales/en');
    expect(state.scan.keys.sort()).toEqual(['farewell', 'greeting', 'welcome']);
    expect(state.locales.map(l => l.name).sort()).toEqual(['locales/de', 'locales/en', 'locales/fr']);
    expect(state.diff).toBeDefined();
    expect(state.stale.summary.unused).toBeGreaterThanOrEqual(1);
  });
});
