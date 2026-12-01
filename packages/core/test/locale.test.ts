import { describe, it, expect } from 'vitest';
import { parseLocale, writeLocale, setValue, getValue, detectFormat } from '../src/locale.js';

describe('locale parsers', () => {
  it('parses JSON and round-trips', () => {
    const src = JSON.stringify({ a: '1', b: { c: '2' } }, null, 2);
    const d = parseLocale(src, 'json');
    expect(d.entries.map(e => e.key).sort()).toEqual(['a', 'b.c']);
    const out = writeLocale(d);
    expect(JSON.parse(out)).toEqual({ a: '1', b: { c: '2' } });
  });

  it('parses JSONC with comments and trailing commas', () => {
    const src = `{\n  // comment\n  "a": "1",\n  "b": "2",\n}`;
    const d = parseLocale(src, 'jsonc');
    expect(getValue(d, 'a')).toBe('1');
    expect(getValue(d, 'b')).toBe('2');
  });

  it('parses YAML and round-trips', () => {
    const src = 'a: 1\nb:\n  c: 2\n';
    const d = parseLocale(src, 'yaml');
    expect(getValue(d, 'a')).toBe('1');
    expect(getValue(d, 'b.c')).toBe('2');
    const out = writeLocale(d);
    expect(parseLocale(out, 'yaml').entries.map(e => e.key).sort()).toEqual(['a', 'b.c']);
  });

  it('parses .properties with comments and escapes', () => {
    const src = '# header\nkey1=value1\nkey2=va\\nlued\nkey3=val # trailing\n';
    const d = parseLocale(src, 'properties');
    expect(getValue(d, 'key1')).toBe('value1');
    expect(getValue(d, 'key2')).toBe('va\nlued');
    expect(getValue(d, 'key3')).toBe('val');
  });

  it('setValue updates existing and appends new', () => {
    const d = parseLocale('{"a":"1"}', 'json');
    const d2 = setValue(d, 'a', '2');
    expect(getValue(d2, 'a')).toBe('2');
    const d3 = setValue(d2, 'b', '3');
    expect(getValue(d3, 'b')).toBe('3');
  });

  it('detects formats', () => {
    expect(detectFormat('x.json')).toBe('json');
    expect(detectFormat('x.jsonc')).toBe('jsonc');
    expect(detectFormat('x.yaml')).toBe('yaml');
    expect(detectFormat('x.properties')).toBe('properties');
  });
});
