// The built game from dist: whole races from the menu to the results on Easy, Normal and Hard, then a time trial.
// The first seconds of each are driven with real keys; the rest runs at full speed with the auto driver.
import { test, expect } from '@playwright/test';

const DASHES = /[\u002D\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;
const HEADLESS_NOTE = /GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels/;
const drive = (page, seconds) => page.evaluate((k) => { const t0 = window.nest.stepper.time; return new Promise((r) => { const go = () => (window.nest.stepper.time - t0 >= k ? r() : requestAnimationFrame(go)); go(); }); }, seconds);
const noDashes = async (page) => { const text = await page.evaluate(() => document.body.innerText); expect([...text].filter((ch) => DASHES.test(ch)), text).toEqual([]); };

test('dist: menu to results on every difficulty and in time trial', async ({ page }) => {
	const bad = [];
	page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|gl_|program|THREE/i.test(t))) && !HEADLESS_NOTE.test(t)) bad.push(`${m.type()}: ${t}`); });
	page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
	// a song cut off by the next one (a new race, the menu, a reload) is cancelled by the browser: that is not a fault
	page.on('requestfailed', (r) => { const why = r.failure()?.errorText ?? ''; if (/\.m4a$/.test(r.url()) && why === 'net::ERR_ABORTED') return; bad.push(`request failed: ${r.url()} (${why})`); });
	await page.goto('/?q=low');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 300000 });
	expect(await page.evaluate(() => document.querySelector('script[type=module]').src)).toMatch(/assets\/index_[0-9a-f]+\.js/); // the built bundle, not the sources
	await expect(page.locator('.titlePanel img.logo')).toBeVisible();
	const summary = {};
	for (const mode of ['easy', 'normal', 'hard', 'trial']) {
		await page.locator(`button[data-mode=${mode}]`).click();
		if (await page.locator('.controlsCard').count()) await page.locator('button[data-mode=go]').click();
		// the lights take about 6 s of driving time, at most 0.1 s a frame: software drawing at near 1 s a frame needs over a minute
		await page.waitForFunction(() => window.nest.sim?.state === 'racing', null, { timeout: 180000 });
		await page.keyboard.down('KeyQ'); await drive(page, 2); await page.keyboard.up('KeyQ');
		await page.evaluate(() => window.nest.run(600));
		await page.waitForSelector('table.results', { timeout: 30000 });
		await noDashes(page);
		const s = await page.evaluate(() => { const sim = window.nest.sim, rows = sim.results(); return { done: sim.done, rows: rows.map((r) => ({ name: r.name, place: r.place, time: r.time === null ? null : +r.time.toFixed(2), best: r.best === null ? null : +r.best.toFixed(2), estimated: !!r.estimated, player: !!r.player })) }; });
		summary[mode] = s;
		expect(s.done).toBe(true);
		if (mode === 'trial') expect(s.rows).toHaveLength(1);
		else { expect(s.rows).toHaveLength(4); expect(s.rows.map((r) => r.place).sort()).toEqual([1, 2, 3, 4]); }
		expect(s.rows.every((r) => r.time !== null && r.time > 100)).toBe(true);
		await page.screenshot({ path: `shots/dist_${mode}.png` });
		await page.locator('table.results ~ .row button', { hasText: 'Menu' }).click();
		await expect(page.locator('.titlePanel')).toBeVisible();
	}
	console.log('dist races', JSON.stringify(summary));
	expect(bad).toEqual([]);
});
