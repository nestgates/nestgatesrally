// NEST Gates artwork for the circuit: barrier panels, billboards, flags, arches, boards. Drawn once on canvases.
// Logos are the trimmed copies in public/logos (made by scripts/trimLogos.js from brand/). They are drawn at their own
// proportions, never stretched, mirrored, recoloured or redrawn. Text is drawn the right way round; the meshes face
// the driver, so nothing is ever seen mirrored.
import * as T from 'three';

export const INK = { white: '#f0f0f0', black: '#1a1a1a', charcoal: '#4f4e51', lime: '#b5cc3c', earth: '#9e3f24', clay: '#c4683f' };
const FONT = (w, px) => `${w} ${px}px Montserrat, "Segoe UI", Arial, sans-serif`;
export const TAGLINE = 'Building what comes next.';
export const SITE = 'nestgates.site';

const image = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error(`could not load ${src}`)); i.src = src; });
export async function loadLogos(base = import.meta.env?.BASE_URL ?? './') {
	const [nWave, emblem, rally] = await Promise.all(['nWave', 'emblem', 'rally'].map((n) => image(`${base}logos/${n}.png`)));
	try { await Promise.all([document.fonts.load(FONT(800, 80)), document.fonts.load(FONT(500, 80))]); } catch { /* the fallback font is fine */ }
	return { nWave, emblem, rally, mark: iconOf(emblem) };
}
// the dark icon alone: the emblem without the name under it (the name sits below 79 percent of its height). For
// boards that write the name beside the icon, so the name is not there twice
function iconOf(emblem) {
	const h = Math.round(emblem.height*.79), c = document.createElement('canvas'); c.width = emblem.width; c.height = h;
	c.getContext('2d').drawImage(emblem, 0, 0, emblem.width, h, 0, 0, emblem.width, h); return c;
}

// a logo inside a box, as large as fits, centred, at its own proportions
const logo = (g, img, cx, cy, maxW, maxH) => { const k = Math.min(maxW/img.width, maxH/img.height), w = img.width*k, h = img.height*k; g.drawImage(img, cx - w/2, cy - h/2, w, h); return w; };
// text as large as fits
const text = (g, what, cx, cy, maxW, maxH, { weight = 800, color = INK.white, align = 'center' } = {}) => {
	g.font = FONT(weight, 100); const w = g.measureText(what).width, px = Math.min(maxH/.74, 100*maxW/w);
	g.font = FONT(weight, px); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(what, cx, cy + px*.04);
	return g.measureText(what).width;
};
const canvas = (w, h, bg) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); return [c, g]; };

// imigongo inspired: zigzag bands and nested diamonds in black, white and earth red. Our own pattern, not a copy.
function imigongo(g, w, h, variant) {
	g.fillStyle = INK.black; g.fillRect(0, 0, w, h);
	const band = h/4, step = band*1.15;
	if (variant === 0) {
		for (let row = 0; row < 4; row++) {
			const y0 = row*band, up = row % 2;
			g.beginPath(); g.moveTo(0, y0 + (up ? band : 0));
			for (let x = 0; x <= w + step; x += step) { g.lineTo(x + step/2, y0 + (up ? 0 : band)); g.lineTo(x + step, y0 + (up ? band : 0)); }
			g.lineTo(w, y0 + band); g.lineTo(0, y0 + band); g.closePath();
			g.fillStyle = row === 1 || row === 2 ? INK.earth : INK.white; g.globalAlpha = row === 0 || row === 3 ? .95 : 1; g.fill(); g.globalAlpha = 1;
			// thin white rule between bands
			g.fillStyle = INK.white; g.fillRect(0, y0 - 2, w, 4);
		}
	} else {
		const size = h*.46;
		for (let x = size*.5, i = 0; x < w + size; x += size*1.1, i++) for (let k = 3; k >= 1; k--) {
			const r = size*k/3; g.beginPath(); g.moveTo(x, h/2 - r); g.lineTo(x + r*.9, h/2); g.lineTo(x, h/2 + r); g.lineTo(x - r*.9, h/2); g.closePath();
			g.fillStyle = [INK.black, i % 2 ? INK.earth : INK.white, INK.black, i % 2 ? INK.white : INK.earth][k]; g.fill();
		}
		g.fillStyle = INK.white; g.fillRect(0, 0, w, h*.07); g.fillRect(0, h*.93, w, h*.07);
	}
}
// corner arrows: the way the road turns, seen from the road. dir 1: the road turns right
function chevrons(g, w, h, dir) {
	g.fillStyle = INK.black; g.fillRect(0, 0, w, h);
	const n = 3, cw = w/n;
	for (let i = 0; i < n; i++) {
		const cx = cw*(i + .5), a = cw*.28*dir, t = cw*.16*dir;
		g.beginPath(); g.moveTo(cx - a, h*.1); g.lineTo(cx - a + t, h*.1); g.lineTo(cx + a + t, h*.5); g.lineTo(cx - a + t, h*.9); g.lineTo(cx - a, h*.9); g.lineTo(cx + a, h*.5); g.closePath();
		g.fillStyle = INK.white; g.fill();
	}
	g.fillStyle = INK.earth; g.fillRect(0, h*.94, w, h*.06); g.fillRect(0, 0, w, h*.06);
}

// the painters, by name. Each returns a canvas. Panel faces are 4 by 1 (barriers and banners), billboards 3 by 1
const PAINT = {
	emblem: (L) => { const [c, g] = canvas(1024, 256, INK.white); logo(g, L.emblem, 512, 128, 900, 236); g.fillStyle = INK.lime; g.fillRect(0, 244, 1024, 12); return c; },
	name: (L) => {
		const [c, g] = canvas(1024, 256, INK.black);
		const tw = (() => { g.font = FONT(800, 100); return g.measureText('NEST Gates').width; })(), th = 150, k = th/.74/100, total = 190 + 26 + tw*k;
		const x0 = 512 - Math.min(total, 980)/2; logo(g, L.nWave, x0 + 95, 128, 190, 190);
		text(g, 'NEST Gates', x0 + 190 + 26, 130, 980 - 216, th, { align: 'left' }); return c;
	},
	site: (L) => {
		const [c, g] = canvas(1024, 256, INK.white);
		logo(g, L.emblem, 120, 128, 190, 200);
		g.font = FONT(800, 100); const w = g.measureText(SITE).width, px = Math.min(120/.74, 100*760/w); g.font = FONT(800, px); g.textBaseline = 'middle'; g.textAlign = 'left';
		const main = g.measureText('nestgates').width; g.fillStyle = INK.black; g.fillText('nestgates', 230, 132); g.fillStyle = INK.charcoal; g.fillText('.site', 230 + main, 132);
		g.fillStyle = INK.lime; g.fillRect(230, 200, main*.35, 10); return c;
	},
	imigongoA: () => { const [c, g] = canvas(1024, 256, INK.black); imigongo(g, 1024, 256, 0); return c; },
	imigongoB: () => { const [c, g] = canvas(1024, 256, INK.black); imigongo(g, 1024, 256, 1); return c; },
	arrowRight: () => { const [c, g] = canvas(1024, 256, INK.black); chevrons(g, 1024, 256, 1); return c; },
	arrowLeft: () => { const [c, g] = canvas(1024, 256, INK.black); chevrons(g, 1024, 256, -1); return c; },
	// billboards, 3 by 1
	boardEmblem: (L) => { const [c, g] = canvas(1536, 512, INK.white); logo(g, L.mark, 300, 256, 440, 400); text(g, 'NEST Gates', 980, 210, 900, 190, { color: INK.black }); text(g, SITE, 980, 370, 700, 80, { weight: 500, color: INK.charcoal }); g.fillStyle = INK.lime; g.fillRect(0, 490, 1536, 22); return c; },
	boardTagline: (L) => { const [c, g] = canvas(1536, 512, INK.black); logo(g, L.nWave, 230, 256, 330, 330); text(g, TAGLINE, 900, 220, 1080, 140); text(g, SITE, 900, 370, 600, 76, { weight: 500, color: INK.lime }); return c; },
	boardRally: (L) => { const [c, g] = canvas(1536, 512, INK.black); logo(g, L.rally, 768, 230, 1380, 360); text(g, SITE, 768, 450, 600, 60, { weight: 500 }); return c; },
	// flags: tall, 1 by 4. The name runs up the flag, read with the head tilted, as on real feather flags
	flagDark: (L) => {
		const [c, g] = canvas(256, 1024, INK.black); logo(g, L.nWave, 128, 140, 200, 200);
		g.save(); g.translate(128, 620); g.rotate(-Math.PI/2); text(g, 'NEST Gates', 0, 0, 700, 150); g.restore();
		g.fillStyle = INK.lime; g.fillRect(0, 990, 256, 34); return c;
	},
	flagLight: (L) => {
		const [c, g] = canvas(256, 1024, INK.white); logo(g, L.emblem, 128, 150, 210, 230);
		g.save(); g.translate(128, 640); g.rotate(-Math.PI/2); text(g, SITE, 0, 0, 640, 120, { color: INK.black }); g.restore();
		g.fillStyle = INK.black; g.fillRect(0, 990, 256, 34); return c;
	},
	// the start and finish arch, 6 by 1
	archRally: (L) => { const [c, g] = canvas(2048, 340, INK.black); logo(g, L.rally, 1024, 170, 1500, 300); g.fillStyle = INK.lime; g.fillRect(0, 326, 2048, 14); for (const x of [180, 1868]) logo(g, L.nWave, x, 170, 200, 200); return c; },
	// over the tunnel mouths, 6 by 1
	archName: (L) => { const [c, g] = canvas(2048, 340, INK.black); const w = text(g, 'NEST Gates', 1110, 175, 1300, 230); logo(g, L.nWave, 1110 - w/2 - 150, 170, 230, 230); g.fillStyle = INK.lime; g.fillRect(0, 0, 2048, 12); return c; },
	// braking boards, 1 by 1.3
	board150: () => brakeBoard('150'), board100: () => brakeBoard('100'), board50: () => brakeBoard('50'),
};
function brakeBoard(n) { const [c, g] = canvas(256, 332, INK.white); g.fillStyle = INK.black; g.fillRect(0, 0, 256, 18); g.fillRect(0, 314, 256, 18); text(g, n, 128, 170, 220, 170, { color: INK.black }); return c; }

export function brandArt(logos, renderer) {
	const cache = new Map(), aniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 8;
	return {
		logos,
		texture(name) {
			if (!cache.has(name)) {
				const t = new T.CanvasTexture(PAINT[name](logos));
				t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(16, aniso); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
				cache.set(name, t);
			}
			return cache.get(name);
		},
		canvas: (name) => PAINT[name](logos),
	};
}
