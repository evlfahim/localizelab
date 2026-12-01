import { describe, it, expect } from 'vitest';
import { VERSION, placeholder } from '../src/index.js';

describe('core engine', () => {
  it('exposes version', () => {
    expect(VERSION).toBe('0.1.0');
  });
  it('placeholder returns ready string', () => {
    expect(placeholder()).toBe('core engine ready');
  });
});
