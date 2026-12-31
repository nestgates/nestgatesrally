// Serves the built game from dist on this computer only, and opens it in the default browser.
// Plain Node, no packages. Run: node scripts/serve.js   Options: --port 4317, --no-open
// --lan: also serve it to phones and tablets on the same home network, and print the address to type on them.
// Off unless asked for (StartOnPhone.bat asks). It stops when this window closes.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { exec } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const lan = args.includes('--lan');
const port = Number(args[args.indexOf('--port') + 1]) || (lan ? 4318 : 4317);
const open = !args.includes('--no-open') && !lan;
// this computer's addresses on the home network (private IPv4 only)
const homeAddresses = () => Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map((a) => a.address);
const root = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const TYPES = { '.m4a': 'audio/mp4', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };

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
		const body = await readFile(file), type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
		// a part of the file when asked (Range): browsers fetch music this way, and need it to play a song from the start again
		const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
		if (range && (range[1] || range[2])) {
			const size = body.length, from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2])), to = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
			if (from >= size || from > to) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end(); return; }
			res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${from}-${to}/${size}`, 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
			res.end(body.subarray(from, to + 1)); return;
		}
		res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
		res.end(body);
	} catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); }
});
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
	const url = `http://localhost:${port}/`;
	console.log(`NEST Gates Rally is running at ${url}`);
	if (lan) {
		const list = homeAddresses();
		if (!list.length) console.log('No home network found. Connect this computer to your WiFi or router and start again.');
		else {
			console.log('');
			console.log('On your phone, join the same home network, open the browser and type:');
			for (const a of list) console.log(`    http://${a}:${port}/`);
			console.log('');
			console.log('If Windows asks whether Node.js may use the network, allow Private networks only.');
		}
	}
	console.log('Close this window to stop the game server.');
	if (open) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
});
server.on('error', (e) => {
	if (e.code === 'EADDRINUSE') { console.log(lan ? `Port ${port} is busy: the game may already be running for phones in another window.` : `Port ${port} is busy: the game may already be running. Opening it.`); if (open) exec(`start "" "http://localhost:${port}/"`); setTimeout(() => process.exit(0), 500); }
	else { console.error(e.message); process.exit(1); }
});
