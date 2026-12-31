// The race in a real browser: menu, lights, racing with rivals, pause, results, time trial ghost
import { test, expect } from '@playwright/test';

const HEADLESS_NOTE = /GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels/;
const watch = (page) => {
	const bad = [];
	page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|gl_|program|THREE/i.test(t))) && !HEADLESS_NOTE.test(t)) bad.push(`${m.type()}: ${t}`); });
	page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
	return bad;
};
const DASHES = /[\u002D\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;
const noDashes = async (page) => { const text = await page.evaluate(() => document.body.innerText); expect([...text].filter((ch) => DASHES.test(ch)), text).toEqual([]); };
const loaded = (page) => page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });

test('menu, lights, race with rivals, pause, results', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low');
	await loaded(page);
	await expect(page.locator('.panel h1')).toHaveText('NEST Gates Rally');
	await page.screenshot({ path: 'shots/menu.png' });
	await noDashes(page);
	// keyboard only: down to Hard, Enter. Before the first race the controls card shows: Enter starts
	await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
	await expect(page.locator('.controlsCard')).toBeVisible();
	await expect(page.locator('.controlsCard')).toContainText('accelerate');
	await page.screenshot({ path: 'shots/controls.png' });
	await noDashes(page);
	await page.keyboard.press('Enter');
	await page.waitForFunction(() => window.nest.sim?.lights >= 3, null, { timeout: 180000 });
	await page.screenshot({ path: 'shots/lights.png' });
	const grid = await page.evaluate(() => ({ mode: window.nest.sim.mode, difficulty: window.nest.sim.difficulty, cars: window.nest.sim.cars.length, place: window.nest.sim.player.place }));
	expect(grid).toEqual({ mode: 'race', difficulty: 'hard', cars: 4, place: 4 });
	await page.waitForFunction(() => window.nest.sim.state === 'racing', null, { timeout: 180000 });
	await page.keyboard.down('KeyQ'); await page.waitForTimeout(2500);
	await page.screenshot({ path: 'shots/raceStart.png' });
	await page.keyboard.up('KeyQ');
	// pause and resume
	await page.keyboard.press('Escape');
	await expect(page.locator('.panel h2')).toHaveText('Paused');
	await noDashes(page);
	const t0 = await page.evaluate(() => window.nest.sim.raceT); await page.waitForTimeout(500);
	expect(await page.evaluate(() => window.nest.sim.raceT)).toBe(t0);
	await page.keyboard.press('Enter');
	// the rest of the race at full speed, then results
	await page.evaluate(() => window.nest.run(400));
	await page.waitForSelector('table.results', { timeout: 20000 });
	await page.screenshot({ path: 'shots/results.png' });
	await noDashes(page);
	const rows = await page.locator('table.results tr').count();
	expect(rows).toBe(5);
	console.log('results:', (await page.locator('table.results').innerText()).replace(/\s+/g, ' '));
	expect(bad).toEqual([]);
});

test('time trial: a ghost after one lap, saved for next time', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low');
	await loaded(page);
	await page.locator('button[data-mode=trial]').click();
	await page.locator('button[data-mode=go]').click(); // the controls card, before the first race
	// the lights take about 5 s of game time, and the game runs at most 0.1 s of it a picture: with software drawing on
	// a busy machine a picture can take over a second, so 60 s of real time was sometimes not enough (the one failure)
	await page.waitForFunction(() => window.nest.sim?.state === 'racing', null, { timeout: 180000 });
	await page.evaluate(() => window.nest.run(55));
	const g = await page.evaluate(() => ({ lap: window.nest.sim.player.lap, ghost: window.nest.sim.ghost?.time ?? null, saved: !!localStorage.getItem('nestRally.ghost') }));
	expect(g.lap).toBeGreaterThanOrEqual(1); expect(g.ghost).toBeGreaterThan(30); expect(g.saved).toBe(true);
	await page.evaluate(() => window.nest.run(4));
	await page.waitForTimeout(600);
	await page.screenshot({ path: 'shots/ghost.png' });
	expect(bad).toEqual([]);
});
