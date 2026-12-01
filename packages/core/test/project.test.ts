import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setLocaleValue, deleteLocaleValue } from '../src/project.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'loc-'));
  await mkdir(join(dir, 'locales'), { recursive: true });
  await writeFile(join(dir, 'locales', 'en.json'), JSON.stringify({ greeting: 'Hello', bye: 'Bye' }, null, 2));
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('setLocaleValue/deleteLocaleValue', () => {
  it('sets and deletes a value', async () => {
    await setLocaleValue(dir, 'locales/en', 'greeting', 'Hi');
    let raw = JSON.parse(await readFile(join(dir, 'locales', 'en.json'), 'utf8'));
    expect(raw.greeting).toBe('Hi');
    await deleteLocaleValue(dir, 'locales/en', 'bye');
    raw = JSON.parse(await readFile(join(dir, 'locales', 'en.json'), 'utf8'));
    expect(raw.bye).toBeUndefined();
    expect(raw.greeting).toBe('Hi');
  });
});
