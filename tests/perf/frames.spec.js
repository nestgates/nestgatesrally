// Real frame time with four cars and full scenery at metres 60, 430, 740, 1130 and 1450, per quality level.
// Writes shots/perf.json. Frame time is measured between animation frames with the 60 Hz cap off.
import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const METRES = [60, 430, 740, 1130, 1450];
const LEVELS = (process.env.LEVELS ?? 'medium,low,high').split(',');
const results = {};

for (const q of LEVELS) test(`frame time, ${q}`, async ({ page }) => {
	const errors = []; page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(`/?q=${q}${process.env.ROUTE ? '&' + process.env.ROUTE : ''}`);
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 300000 });
	const gpu = await page.evaluate(() => { const gl = window.nest.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); });
	await page.evaluate(() => { window.nest.start('race', 'normal'); window.nest.run(7); });
	const out = { gpu, full: await page.evaluate(() => window.nest.full), size: await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), metres: {} };
	for (const m of METRES) {
		await page.evaluate((s) => window.nest.pack(s), m);
		await page.waitForTimeout(800);
		out.metres[m] = await page.evaluate(() => new Promise((done) => {
			const t = [], c = window.nest.cpu; Object.assign(c, { steps: 0, sim: 0, draw: 0, frames: 0 }); let last = performance.now();
			const go = (now) => { t.push(now - last); last = now; if (t.length < 200) requestAnimationFrame(go); else { const a = t.slice(20).sort((x, y) => x - y); done({ average: +(a.reduce((p, q) => p + q, 0)/a.length).toFixed(2), p95: +a[Math.floor(a.length*.95)].toFixed(2), over25: +(a.filter((q) => q > 25).length/a.length*100).toFixed(1), simMs: +(c.sim/c.frames).toFixed(2), drawCallMs: +(c.draw/c.frames).toFixed(2), stepsPerFrame: +(c.steps/c.frames).toFixed(2), worst: +a[a.length - 1].toFixed(1) }); } };
			requestAnimationFrame(go);
		}));
	}
	out.errors = errors;
	results[q] = out;
	console.log(q, JSON.stringify(out));
	mkdirSync('shots', { recursive: true }); writeFileSync(process.env.VSYNC ? 'shots/perfVsync.json' : 'shots/perf.json', JSON.stringify(results, null, 1));
});
