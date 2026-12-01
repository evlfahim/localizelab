import { describe, it, expect } from 'vitest';
import { scanSource } from '../src/scanner.js';

describe('scanSource', () => {
  it('extracts JS/TS keys with line numbers', () => {
    const src = `const a = t('hello.world');\nconst b = i18n.t("welcome");\nconst c = $t('bye');\n`;
    const r = scanSource('a.ts', src);
    expect(r.keys.sort()).toEqual(['bye', 'hello.world', 'welcome']);
    expect(r.usages.find(u => u.key === 'hello.world')?.line).toBe(1);
    expect(r.usages.find(u => u.key === 'welcome')?.line).toBe(2);
  });
  it('extracts Python keys', () => {
    const r = scanSource('a.py', `x = _("greeting")\ny = __('farewell')\n`);
    expect(r.keys.sort()).toEqual(['farewell', 'greeting']);
  });
  it('extracts Go keys', () => {
    const r = scanSource('a.go', `x := t("greeting")\ny := i18n.T("farewell")\n`);
    expect(r.keys.sort()).toEqual(['farewell', 'greeting']);
  });
  it('extracts Ruby keys', () => {
    const r = scanSource('a.rb', `x = I18n.t('greeting')\ny = t("farewell")\n`);
    expect(r.keys.sort()).toEqual(['farewell', 'greeting']);
  });
  it('extracts Java keys', () => {
    const r = scanSource('a.java', `x = t("greeting");\ny = tr("farewell");\n`);
    expect(r.keys.sort()).toEqual(['farewell', 'greeting']);
  });
  it('extracts PHP keys', () => {
    const r = scanSource('a.php', `x = __('greeting');\ny = _("farewell");\n`);
    expect(r.keys.sort()).toEqual(['farewell', 'greeting']);
  });
  it('extracts Rust keys', () => {
    const r = scanSource('a.rs', `let x = t!("greeting");\nlet y = _("farewell");\n`);
    expect(r.keys.sort()).toEqual(['farewell', 'greeting']);
  });
  it('ignores unsupported extensions', () => {
    expect(scanSource('a.txt', `t('x')`).keys).toEqual([]);
  });
});
