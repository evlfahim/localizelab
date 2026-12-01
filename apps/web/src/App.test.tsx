import { describe, it, expect } from 'vitest';
import { VERSION } from '@localize-lab/core';

describe('web app', () => {
  it('imports core engine', () => {
    expect(VERSION).toBe('0.1.0');
  });
});
