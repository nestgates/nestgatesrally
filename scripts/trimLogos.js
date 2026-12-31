// Makes trimmed copies of the NEST Gates logos with simple names. The originals in brand/ are only read, never changed.
// Trimming removes empty transparent border only: colours, shape and proportions stay exactly as drawn.
// Plain Node (zlib), no extra packages, lossless. Run: node scripts/trimLogos.js (OUT_DIR=folder writes elsewhere)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';

// the last number: the widest the copy needs to be. The game never draws the icons wider than 330 px (the N wave) and
// 440 px (the emblem), so 1.25 times that loses nothing that can be seen. The game logo stays full size (title, arch)
const JOBS = [
	['brand/Minimalist N Wave Logo.png', 'public/logos/nWave.png', 420], // light icon, for dark panels
	['brand/NEST Gates Emblem Logo.png', 'public/logos/emblem.png', 560], // dark icon with the name, for off white panels
	['brand/Neon NEST Gates Rally Logo.png', 'public/logos/rally.png', Infinity], // the game logo
];
// smaller by averaging the area each new pixel covers, with colour weighted by alpha so edges keep their colour
function shrink({ w, h, px }, W) {
	if (W >= w) return { w, h, px };
	const k = w/W, H = Math.round(h/k), out = Buffer.alloc(W*H*4), kx = w/W, ky = h/H;
	for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
		const x0 = X*kx, x1 = x0 + kx, y0 = Y*ky, y1 = y0 + ky; let r = 0, g = 0, b = 0, a = 0, n = 0;
		for (let y = Math.floor(y0); y < Math.ceil(y1); y++) { const wy = Math.min(y + 1, y1) - Math.max(y, y0);
			for (let x = Math.floor(x0); x < Math.ceil(x1); x++) { const wt = wy*(Math.min(x + 1, x1) - Math.max(x, x0)), i = (y*w + x)*4, al = px[i + 3]*wt; r += px[i]*al; g += px[i + 1]*al; b += px[i + 2]*al; a += al; n += wt; } }
		const o = (Y*W + X)*4; out[o + 3] = Math.round(a/n); if (a > 0) { out[o] = Math.round(r/a); out[o + 1] = Math.round(g/a); out[o + 2] = Math.round(b/a); }
	}
	return { w: W, h: H, px: out };
}
const CUT = 48; // alpha below this counts as empty when finding the border (the files have faint specks and soft glow)

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function decode(file) {
	const b = readFileSync(file);
	let p = 8, w = 0, h = 0; const idat = [];
	while (p < b.length) {
		const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + len);
		if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error(`${file}: only 8 bit RGBA, not interlaced`); }
		if (type === 'IDAT') idat.push(data);
		p += 12 + len;
	}
	const raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w*h*4), row = w*4;
	for (let y = 0; y < h; y++) {
		const f = raw[y*(row + 1)], src = raw.subarray(y*(row + 1) + 1, (y + 1)*(row + 1)), out = px.subarray(y*row, (y + 1)*row), up = y ? px.subarray((y - 1)*row, y*row) : null;
		for (let i = 0; i < row; i++) {
			const a = i >= 4 ? out[i - 4] : 0, u = up ? up[i] : 0, c = up && i >= 4 ? up[i - 4] : 0;
			let v = src[i];
			if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1;
			else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
			out[i] = v & 255;
		}
	}
	return { w, h, px };
}
function encode(img) { const a = pack(img, true), b = pack(img, false); return a.length < b.length ? a : b; } // the smaller of the two
function pack({ w, h, px }, adaptive) {
	// every row gets the PNG filter that leaves the smallest numbers (the usual way to pick one): this is lossless
	const row = w*4, raw = Buffer.alloc((row + 1)*h), cand = Array.from({ length: 5 }, () => Buffer.alloc(row));
	for (let y = 0; y < h; y++) {
		const cur = px.subarray(y*row, (y + 1)*row), up = y ? px.subarray((y - 1)*row, y*row) : null;
		let best = 0, bestSum = Infinity;
		for (let f = 0; f < 5; f++) {
			const out = cand[f]; let sum = 0;
			for (let i = 0; i < row; i++) {
				const a = i >= 4 ? cur[i - 4] : 0, u = up ? up[i] : 0, c = up && i >= 4 ? up[i - 4] : 0;
				let pr = 0;
				if (f === 1) pr = a; else if (f === 2) pr = u; else if (f === 3) pr = (a + u) >> 1;
				else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); pr = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
				const v = (cur[i] - pr) & 255; out[i] = v; sum += v < 128 ? v : 256 - v;
			}
			if (sum < bestSum) { bestSum = sum; best = f; }
			if (!adaptive) break; // filter 0 only
		}
		raw[y*(row + 1)] = best; cand[best].copy(raw, y*(row + 1) + 1);
	}
	const chunk = (type, data) => { const t = Buffer.from(type, 'latin1'), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
	const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const DIR = process.env.OUT_DIR ?? 'public/logos';
mkdirSync(DIR, { recursive: true });
for (const [from, out, widest] of JOBS) {
	const to = out.replace('public/logos', DIR);
	const img = decode(from);
	// the border: rows and columns with enough solid pixels (a lone speck does not count)
	const cols = new Uint32Array(img.w), rows = new Uint32Array(img.h);
	for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.px[(y*img.w + x)*4 + 3] >= CUT) { cols[x]++; rows[y]++; }
	const first = (a) => a.findIndex((n) => n >= 3), last = (a) => a.length - 1 - [...a].reverse().findIndex((n) => n >= 3);
	const pad = Math.round(Math.min(img.w, img.h)*.02);
	const x0 = Math.max(0, first(cols) - pad), x1 = Math.min(img.w - 1, last(cols) + pad), y0 = Math.max(0, first(rows) - pad), y1 = Math.min(img.h - 1, last(rows) + pad);
	const w = x1 - x0 + 1, h = y1 - y0 + 1, px = Buffer.alloc(w*h*4);
	for (let y = 0; y < h; y++) img.px.copy(px, y*w*4, ((y + y0)*img.w + x0)*4, ((y + y0)*img.w + x1 + 1)*4);
	// a fully transparent pixel shows nothing whatever its colour: make it black, which packs far smaller
	for (let i = 0; i < px.length; i += 4) if (px[i + 3] === 0) px[i] = px[i + 1] = px[i + 2] = 0;
	const small = shrink({ w, h, px }, widest), file = encode(small);
	writeFileSync(to, file);
	console.log(`${to}: ${small.w} by ${small.h}, ${Math.round(file.length/1024)} KB (trimmed ${w} by ${h} from ${img.w} by ${img.h}, ratio ${(small.w/small.h).toFixed(3)})`);
}
