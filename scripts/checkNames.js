// No dash characters in file and folder names (rule 3). Tool folders and package files are exempt.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = new Set(['node_modules', '.git', 'shots', 'tests/output']);
const EXEMPT = new Set(['package-lock.json']); // written by npm, its name cannot change
const bad = [];
const walk = (dir) => {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name).replaceAll('\\', '/');
		if (SKIP.has(e.name) || SKIP.has(p)) continue;
		if (/[\u002D\u2010-\u2015\u2212]/.test(e.name) && !EXEMPT.has(e.name)) bad.push(p);
		if (e.isDirectory()) walk(p);
	}
};
walk('.');
if (bad.length) { console.log('Names with dash characters:\n' + bad.join('\n')); process.exit(1); }
console.log('No dash characters in file or folder names (package-lock.json is exempt: npm names it).');
