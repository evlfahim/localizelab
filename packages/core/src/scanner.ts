import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';

export interface Usage {
  key: string;
  file: string;
  line: number;
}

export interface ScanResult {
  keys: string[];
  usages: Usage[];
  files: string[];
}

const PATTERNS: Record<string, RegExp> = {
  '.js': /(?:\bi18n\.t|\$t|\b[t_]{1,2})\s*\(\s*['"`]([^'"`]+)['"`]/g,
  '.jsx': /(?:\bi18n\.t|\$t|\b[t_]{1,2})\s*\(\s*['"`]([^'"`]+)['"`]/g,
  '.mjs': /(?:\bi18n\.t|\$t|\b[t_]{1,2})\s*\(\s*['"`]([^'"`]+)['"`]/g,
  '.cjs': /(?:\bi18n\.t|\$t|\b[t_]{1,2})\s*\(\s*['"`]([^'"`]+)['"`]/g,
  '.ts': /(?:\bi18n\.t|\$t|\b[t_]{1,2})\s*\(\s*['"`]([^'"`]+)['"`]/g,
  '.tsx': /(?:\bi18n\.t|\$t|\b[t_]{1,2})\s*\(\s*['"`]([^'"`]+)['"`]/g,
  '.py': /\b(?:__|_)\s*\(\s*['"]([^'"]+)['"]/g,
  '.go': /\b(?:i18n\.T|t|_|__)\s*\(\s*"([^"]+)"/g,
  '.rb': /\b(?:I18n\.t|t|_|__)\s*\(\s*['"]([^'"]+)['"]/g,
  '.java': /\b(?:i18n\.t|t|tr|_)\s*\(\s*"([^"]+)"/g,
  '.php': /\b(?:__|_|trans|gettext)\s*\(\s*['"]([^'"]+)['"]/g,
  '.rs': /\b(?:t|_|__)!?\s*\(\s*"([^"]+)"/g,
};

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage']);

function lineOf(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (content[i] === '\n') line++;
  return line;
}

export function scanSource(filePath: string, content: string): { keys: string[]; usages: Usage[] } {
  const ext = extname(filePath).toLowerCase();
  const pattern = PATTERNS[ext];
  if (!pattern) return { keys: [], usages: [] };
  const usages: Usage[] = [];
  const seen = new Set<string>();
  pattern.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(content)) !== null) {
    const key = m[1].trim();
    if (!key) continue;
    usages.push({ key, file: filePath, line: lineOf(content, m.index) });
    seen.add(key);
  }
  return { keys: [...seen], usages };
}

async function walk(dir: string, out: string[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith('.') && e.name !== '.') {
      if (SKIP_DIRS.has(e.name)) continue;
    }
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      await walk(p, out);
    } else if (e.isFile() && PATTERNS[extname(e.name).toLowerCase()]) {
      out.push(p);
    }
  }
}

export async function scanProject(rootDir: string): Promise<ScanResult> {
  const files: string[] = [];
  await walk(rootDir, files);
  const keySet = new Set<string>();
  const usages: Usage[] = [];
  const relFiles: string[] = [];
  for (const f of files) {
    const content = await readFile(f, 'utf8');
    const rel = relative(rootDir, f);
    relFiles.push(rel);
    const r = scanSource(rel, content);
    for (const k of r.keys) keySet.add(k);
    for (const u of r.usages) usages.push({ ...u, file: rel });
  }
  return { keys: [...keySet].sort(), usages, files: relFiles.sort() };
}
