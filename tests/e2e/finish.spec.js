// Phase 5 in a real browser: loading bar, title, settings, controls card, sound that follows the barrier, touch,
// the WebGL 2 message, reduced motion from the settings, and debug and tuning hidden until F2 and T.
import { test, expect } from '@playwright/test';

const DASHES = /[\u002D\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;
const HEADLESS_NOTE = /GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels/;
const watch = (page) => {
	const bad = [];
	page.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|gl_|program|THREE/i.test(t))) && !HEADLESS_NOTE.test(t)) bad.push(`${m.type()}: ${t}`); });
	page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
	return bad;
};
const noDashes = async (page) => { const text = await page.evaluate(() => document.body.innerText); expect([...text].filter((ch) => DASHES.test(ch)), text).toEqual([]); };
const loaded = (page) => page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
const drive = (page, seconds) => page.evaluate((k) => { const t0 = window.nest.stepper.time; return new Promise((r) => { const go = () => (window.nest.stepper.time - t0 >= k ? r() : requestAnimationFrame(go)); go(); }); }, seconds);

test('no WebGL 2: a clear message, no errors', async ({ page }) => {
	const bad = watch(page);
	await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : get.call(this, type, ...rest); }; });
	await page.goto('/?q=low');
	await expect(page.locator('.noGl')).toBeVisible({ timeout: 30000 });
	await expect(page.locator('.noGl')).toContainText('WebGL 2');
	await page.screenshot({ path: 'shots/noWebGl.png' });
	await noDashes(page);
	expect(bad).toEqual([]);
});

test('loading bar, title with the logo and the car, settings, controls once, debug hidden', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low');
	await expect(page.locator('#loadFill')).toBeAttached();
	await loaded(page);
	expect(await page.evaluate(() => document.getElementById('loadFill').style.width)).toBe('100%');
	await expect(page.locator('.titlePanel img.logo')).toBeVisible();
	expect(await page.evaluate(() => document.querySelector('.titlePanel img.logo').naturalWidth)).toBeGreaterThan(100);
	await page.waitForTimeout(500);
	await page.screenshot({ path: 'shots/title.png' });
	// debug and tuning are hidden until F2 and T
	expect(await page.evaluate(() => [document.querySelector('.debug')?.hidden ?? true, document.querySelector('.sliders')?.hidden ?? true])).toEqual([true, true]);
	// settings: volumes, quality, reduced motion, steering help, the catch up note; values are kept
	await page.locator('button[data-mode=settings]').click();
	await expect(page.locator('.settingsPanel')).toBeVisible();
	await expect(page.locator('.settingsPanel')).toContainText('4 percent');
	await page.screenshot({ path: 'shots/settings.png' });
	await noDashes(page);
	await page.locator('.settingsPanel input[type=range]').first().fill('40');
	await page.locator('.settingsPanel button', { hasText: 'On' }).first().click(); // reduced motion on
	expect(await page.evaluate(() => ({ reduced: window.nest.fx.reduced, blur: window.nest.on.blur.value, volumes: JSON.parse(localStorage.getItem('nestRally.volumes')) }))).toMatchObject({ reduced: true, blur: 0, volumes: { master: .4 } });
	await page.locator('.settingsPanel button', { hasText: 'Like my device' }).click();
	await page.locator('button[data-mode=back]').click();
	// the controls card before the first race only
	await page.locator('button[data-mode=easy]').click();
	await expect(page.locator('.controlsCard')).toBeVisible();
	await page.locator('button[data-mode=go]').click();
	await page.waitForFunction(() => window.nest.sim?.state === 'countdown');
	await page.evaluate(() => window.nest.toMenu());
	await page.locator('button[data-mode=easy]').click();
	await page.waitForFunction(() => window.nest.sim?.state === 'countdown');
	expect(await page.locator('.controlsCard').count()).toBe(0);
	expect(bad).toEqual([]);
});

test('sound: made after a key, engine follows the throttle, the scrape follows every barrier contact and grows in the slowdown', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?s=400&q=low');
	await loaded(page);
	await page.keyboard.press('KeyQ'); // the first key starts the sound
	await page.waitForFunction(() => window.nest.sound.levels()?.state === 'running', null, { timeout: 30000 }); // a busy machine is slow to start audio
	// the outer barrier of the hairpin: record the scrape every picture while driving into it
	await page.evaluate(() => { window.nest.teleport(416, -11.5); window.nest.c.v = 30; window.nest.c.thM = window.nest.c.thN = window.nest.c.thN - .25; });
	await page.evaluate(() => {
		const n = window.nest; n.trace = [];
		const go = () => { const c = n.c, l = n.sound.levels(); n.trace.push({ contact: c.contact, slow: c.wallSlowing, scrape: l.scrape, grind: l.grind, engine: l.engine, thuds: l.thuds ?? 0 }); if (n.trace.length < 4000) requestAnimationFrame(go); };
		go();
	});
	await page.keyboard.down('KeyQ'); await page.keyboard.down('ArrowLeft'); await drive(page, 2);
	await page.keyboard.up('ArrowLeft'); await page.keyboard.up('KeyQ'); await drive(page, 1.5);
	const t = await page.evaluate(() => window.nest.trace);
	const touching = t.filter((q) => q.contact), slow = touching.filter((q) => q.slow), light = touching.filter((q) => !q.slow), free = t.filter((q) => !q.contact);
	const avg = (a, k) => a.reduce((s, q) => s + q[k], 0)/Math.max(1, a.length);
	const report = { pictures: t.length, touching: touching.length, slow: slow.length, scrapeSlow: avg(slow, 'scrape'), scrapeLight: avg(light, 'scrape'), scrapeFree: avg(free, 'scrape'), grindSlow: avg(slow, 'grind'), thuds: t.at(-1).thuds };
	console.log('sound', JSON.stringify(report));
	expect(touching.length).toBeGreaterThan(0);
	expect(touching.every((q) => q.scrape > .05)).toBe(true); // every contact scrapes
	expect(report.scrapeFree).toBeLessThan(.01);
	if (slow.length && light.length) expect(report.scrapeSlow).toBeGreaterThan(report.scrapeLight); // louder in the slowdown
	// software drawing shows only a few pictures of a contact, so also compare the same car state directly:
	// a light contact, the same contact in the outer barrier slowdown, and no contact
	const direct = await page.evaluate(() => {
		const n = window.nest, s = n.sound, base = { ...n.c, contact: true, wallSlowing: false, v: 20, burning: false, power: 0 }, inp = { throttle: 1 };
		s.update(base, inp, null, 1/60); const light = s.levels().scrape;
		s.update({ ...base, wallSlowing: true }, inp, null, 1/60); const strong = s.levels(), slowScrape = strong.scrape, slowGrind = strong.grind;
		s.update({ ...base, contact: false, wallSlowing: false }, inp, null, 1/60); const none = s.levels().scrape;
		return { light, slowScrape, slowGrind, none };
	});
	console.log('sound direct', JSON.stringify(direct));
	expect(direct.light).toBeGreaterThan(.05); expect(direct.slowScrape).toBeGreaterThan(direct.light*1.8); expect(direct.slowGrind).toBeGreaterThan(.2); expect(direct.none).toBe(0);
	expect(report.thuds).toBeGreaterThan(0);
	// paused: quiet
	await page.keyboard.press('Escape');
	await page.waitForFunction(() => window.nest.sound.levels().hushed === true, null, { timeout: 5000 });
	expect(bad).toEqual([]);
});

test('touch: buttons drive the car, throttle is automatic', async ({ page }) => {
	const bad = watch(page);
	await page.setViewportSize({ width: 900, height: 420 });
	await page.goto('/?s=150&q=low&touch');
	await loaded(page);
	await expect(page.locator('.touch')).toBeVisible();
	await drive(page, .3);
	const auto = await page.evaluate(() => window.nest.stepper.input.throttle);
	const nitro = page.locator('.tNitro'), box = await nitro.boundingBox();
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(56);
	await page.evaluate(() => { window.nest.c.bar = 1; });
	await nitro.dispatchEvent('pointerdown', { pointerId: 5, isPrimary: true });
	await drive(page, .4);
	const held = await page.evaluate(() => ({ nitro: window.nest.stepper.input.nitro, burning: window.nest.c.burning }));
	await page.screenshot({ path: 'shots/touch.png' });
	await nitro.dispatchEvent('pointerup', { pointerId: 5, isPrimary: true });
	await drive(page, .2);
	expect(auto).toBe(1);
	expect(held).toEqual({ nitro: true, burning: true });
	expect(await page.evaluate(() => window.nest.stepper.input.nitro)).toBe(false);
	await page.setViewportSize({ width: 420, height: 900 });
	await expect(page.locator('.turnPhone')).toBeVisible();
	await noDashes(page);
	expect(bad).toEqual([]);
});

test('gamepad in the menus: d pad moves the focus, A presses, B goes back', async ({ page }) => {
	const bad = watch(page);
	// a stand in pad: the test sets its buttons, the game reads it like a real one
	await page.addInitScript(() => {
		window.fakePad = { id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
		navigator.getGamepads = () => [window.fakePad];
	});
	await page.goto('/?q=low');
	await loaded(page);
	const tap = (b) => page.evaluate((i) => new Promise((r) => { const q = window.fakePad.buttons[i]; q.pressed = true; q.value = 1; requestAnimationFrame(() => requestAnimationFrame(() => { q.pressed = false; q.value = 0; requestAnimationFrame(() => requestAnimationFrame(r)); })); }), b);
	const focused = () => page.evaluate(() => document.activeElement?.dataset.mode ?? document.activeElement?.textContent);
	expect(await focused()).toBe('normal');
	await tap(13); expect(await focused()).toBe('hard');
	await tap(12); await tap(12); expect(await focused()).toBe('easy');
	for (let i = 0; i < 6; i++) await tap(13); expect(await focused()).toBe('settings'); // past Race online and Log in
	await tap(0); await expect(page.locator('.settingsPanel')).toBeVisible();
	await tap(1); await expect(page.locator('.titlePanel')).toBeVisible(); // B: back to the title
	await tap(0); // A on Race on Normal: the controls card first
	await expect(page.locator('.controlsCard')).toBeVisible();
	await tap(0);
	await page.waitForFunction(() => window.nest.sim?.state === 'countdown', null, { timeout: 30000 });
	expect(bad).toEqual([]);
});

test('C changes the camera: chase, close behind, bonnet, and the choice is kept; no perfect start in free drive', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?s=300&q=low');
	await loaded(page);
	const said = [];
	await page.exposeFunction('heard', (t) => said.push(t));
	await page.evaluate(() => { const r = document.querySelector('.reward'); new MutationObserver(() => window.heard(r.textContent)).observe(r, { childList: true, characterData: true, subtree: true }); });
	await page.keyboard.down('KeyQ'); await drive(page, 1);
	const modes = [await page.evaluate(() => window.nest.cam.mode)];
	for (let i = 0; i < 3; i++) {
		await page.keyboard.press('KeyC'); await drive(page, .5);
		modes.push(await page.evaluate(() => window.nest.cam.mode));
		await page.screenshot({ path: `shots/camera${i}.png` });
	}
	await page.keyboard.up('KeyQ');
	expect(modes).toEqual(['chase', 'close', 'bonnet', 'chase']);
	await page.keyboard.press('KeyC'); // close, then a fresh start keeps it
	await page.reload(); await loaded(page);
	expect(await page.evaluate(() => window.nest.cam.mode)).toBe('close');
	expect(said.filter((t) => /perfect/i.test(t))).toEqual([]);
	await noDashes(page);
	expect(bad).toEqual([]);
});
