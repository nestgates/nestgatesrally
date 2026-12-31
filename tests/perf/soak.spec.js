// The 20 minute soak on the real graphics chip: races back to back (Easy, Normal, Hard, time trial, menu between),
// the auto driver in real time. Every 30 s: frame time, JavaScript memory, GPU objects. Writes shots/soak.json.
// Run: SOAK_MIN=20 npx playwright test -c playwright.perf.config.js soak
import { test, expect } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

const MINUTES = Number(process.env.SOAK_MIN ?? 20);

test('soak: memory and frame time do not keep growing', async ({ page }) => {
	test.setTimeout((MINUTES + 6)*60000);
	const errors = []; page.on('pageerror', (e) => errors.push(e.message));
	page.on('crash', () => console.log('soak: the page crashed at', new Date().toISOString())); // to tell a crash from a closed window
	page.on('close', () => console.log('soak: the page closed at', new Date().toISOString()));
	await page.goto('/?q=medium');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 300000 });
	const samples = await page.evaluate((minutes) => new Promise((done) => {
		const n = window.nest, modes = [['race', 'easy'], ['race', 'normal'], ['race', 'hard'], ['trial', 'normal']];
		let k = 0, frames = [], last = performance.now(), menuUntil = 0, races = 0;
		const t0 = performance.now(), out = [];
		const next = () => { const [m, d] = modes[k++ % modes.length]; n.start(m, d); n.autopilot(); races++; };
		next();
		const sample = () => {
			const a = frames.slice().sort((x, y) => x - y), i = n.renderer.info;
			out.push({ minute: +((performance.now() - t0)/60000).toFixed(2), races, frameAvg: +(a.reduce((p, q) => p + q, 0)/Math.max(1, a.length)).toFixed(2), frameP95: +(a[Math.floor(a.length*.95)] ?? 0).toFixed(2), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize/1048576).toFixed(1) : null, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? null, sceneObjects: n.scene.children.length, dom: document.getElementsByTagName('*').length });
			frames = [];
		};
		let nextSample = t0 + 30000;
		const go = (now) => {
			frames.push(now - last); last = now;
			const sim = n.sim;
			if (sim?.done && !menuUntil) { menuUntil = now + 3000; n.toMenu(); }
			if (menuUntil && now > menuUntil) { menuUntil = 0; next(); }
			if (now > nextSample) { sample(); nextSample += 30000; }
			if (now - t0 < minutes*60000) requestAnimationFrame(go); else done(out);
		};
		requestAnimationFrame(go);
	}), MINUTES);
	const gpu = await page.evaluate(() => { const gl = window.nest.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; });
	mkdirSync('shots', { recursive: true }); writeFileSync('shots/soak.json', JSON.stringify({ gpu, minutes: MINUTES, samples, errors }, null, 1));
	console.log(JSON.stringify(samples));
	// after the first two minutes of warm up: compare the first third with the last third
	const warm = samples.filter((s) => s.minute >= 2), third = Math.max(1, Math.floor(warm.length/3));
	const avg = (a, key) => a.reduce((p, q) => p + q[key], 0)/a.length;
	const early = warm.slice(0, third), late = warm.slice(-third);
	console.log('early', avg(early, 'frameAvg').toFixed(2), 'ms', avg(early, 'heapMB').toFixed(1), 'MB; late', avg(late, 'frameAvg').toFixed(2), 'ms', avg(late, 'heapMB').toFixed(1), 'MB');
	expect(errors).toEqual([]);
	expect(avg(late, 'frameAvg')).toBeLessThan(avg(early, 'frameAvg')*1.2 + 1);
	expect(avg(late, 'heapMB')).toBeLessThan(avg(early, 'heapMB')*1.2 + 10);
	expect(Math.max(...late.map((s) => s.geometries))).toBeLessThanOrEqual(Math.max(...early.map((s) => s.geometries)) + 4);
	expect(Math.max(...late.map((s) => s.textures))).toBeLessThanOrEqual(Math.max(...early.map((s) => s.textures)) + 2);
	expect(Math.max(...late.map((s) => s.dom))).toBeLessThanOrEqual(Math.max(...early.map((s) => s.dom)) + 60);
});
