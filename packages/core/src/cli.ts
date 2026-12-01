#!/usr/bin/env node
import { VERSION } from './index.js';
import { scanProject } from './scanner.js';

const args = process.argv.slice(2);
const cmd = args[0];

if (cmd === '--version' || cmd === '-v') {
  console.log(VERSION);
} else if (cmd === '--help' || cmd === '-h' || !cmd) {
  console.log('localize - local-first i18n workbench');
  console.log('Usage: localize <command> [options]');
  console.log('Commands: scan, diff, stale, report');
} else if (cmd === 'scan') {
  const dir = args[1] ?? '.';
  const result = await scanProject(dir);
  console.log(JSON.stringify(result, null, 2));
} else {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}
