export const VERSION = '0.1.0';

export interface ScanResult {
  keys: string[];
  usages: Array<{ key: string; file: string; line: number }>;
}

export function placeholder(): string {
  return 'core engine ready';
}
