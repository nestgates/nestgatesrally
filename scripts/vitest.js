// Runs Vitest with the drive letter in capitals. On Windows, a terminal opened on "f:" instead of "F:"
// can make Vitest load itself twice, and then every test file fails with
// "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const pkg = createRequire(import.meta.url).resolve('vitest/package.json');
const bin = join(dirname(pkg), 'vitest.mjs');
const r = spawnSync(process.execPath, [bin, 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(r.status ?? 1);
