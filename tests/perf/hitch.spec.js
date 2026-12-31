// The worst frames of a whole race on this computer's real graphics chip, at a normal 60 Hz: a Normal race driven by
// the auto driver in real time. Each frame over 40 ms is listed with where the player was and what happened then
// (new shader programs, new textures, race events), so freezes can be traced. Writes shots/hitch.json.
// Run: VSYNC=1 npx playwright test -c playwright.perf.config.js tests/perf/hitch.spec.js
import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

test('worst frames of a race', async ({ page }) => {
	test.setTimeout(600000);
	const errors = []; page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(`/?q=${process.env.Q ?? 'medium'}`);
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 300000 });
	await page.waitForTimeout(1500);
	const out = await page.evaluate(() => new Promise((done) => {
		const n = window.nest, info = n.renderer.info, frames = [], slow = [];
		let last = performance.now(), progs = info.programs.length, tex = info.memory.textures, geos = info.memory.geometries, events = [];
		const longTasks = [];
		try { new PerformanceObserver((l) => { for (const e of l.getEntries()) longTasks.push([+(e.startTime/1000).toFixed(2), +e.duration.toFixed(0)]); }).observe({ entryTypes: ['longtask'] }); } catch { /* not offered */ }
		last = performance.now(); n.start('race', 'normal'); n.autopilot(); const startMs = +(performance.now() - last).toFixed(1);
		const t0 = performance.now();
		const go = (now) => {
			const dt = now - last; last = now;
			const sim = n.sim, p = info.programs.length, x = info.memory.textures, g = info.memory.geometries;
			if (sim) for (const e of sim.events) events.push(e.type);
			frames.push(dt);
			if (dt > 40) slow.push({ at: +((now - t0)/1000).toFixed(2), ms: +dt.toFixed(1), s: Math.round(sim?.player.c.s ?? -1), state: sim?.state, newPrograms: p - progs, newTextures: x - tex, newGeometries: g - geos, events: [...new Set(events)].join(' ') });
			progs = p; tex = x; geos = g; events = [];
			if (sim && !sim.done && now - t0 < 240000) requestAnimationFrame(go);
			else {
				const a = frames.slice(0).sort((p, q) => p - q);
				done({ frames: a.length, average: +(a.reduce((p, q) => p + q, 0)/a.length).toFixed(2), worst: +a[a.length - 1].toFixed(1), over34: a.filter((q) => q > 34).length, over50: a.filter((q) => q > 50).length, p99: +a[Math.floor(a.length*.99)].toFixed(1), slow, longTasks: longTasks.filter(([, d]) => d > 40), programs: info.programs.length, startMs });
			}
		};
		requestAnimationFrame(go);
	}));
	out.errors = errors;
	console.log(JSON.stringify(out, null, 1));
	mkdirSync('shots', { recursive: true }); writeFileSync(process.env.OUT ?? 'shots/hitch.json', JSON.stringify(out, null, 1));
});
