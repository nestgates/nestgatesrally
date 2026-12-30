// Serves the built game from dist on this computer only, and opens it in the default browser.
// Plain Node, no packages. Run: node scripts/serve.js   Options: --port 4317, --no-open
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]) || 4317;
const open = !args.includes('--no-open');
const root = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };

try { await stat(join(root, 'index.html')); } catch {
	console.error('The built game is missing. Run: npm run build');
	process.exit(1);
}

const server = createServer(async (req, res) => {
	try {
		const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
		let file = normalize(join(root, path === '/' ? 'index.html' : path));
		if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; } // nothing outside dist
		if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
		const body = await readFile(file);
		res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
		res.end(body);
	} catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); }
});
server.listen(port, '127.0.0.1', () => {
	const url = `http://localhost:${port}/`;
	console.log(`NEST Gates Rally is running at ${url}`);
	console.log('Close this window to stop the game server.');
	if (open) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
});
server.on('error', (e) => {
	if (e.code === 'EADDRINUSE') { console.log(`Port ${port} is busy: the game may already be running. Opening it.`); if (open) exec(`start "" "http://localhost:${port}/"`); setTimeout(() => process.exit(0), 500); }
	else { console.error(e.message); process.exit(1); }
});
