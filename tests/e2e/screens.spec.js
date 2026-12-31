// Section 12 checks in a real browser: screenshots, console errors, shader warnings, dash characters
import { test, expect } from '@playwright/test';

const DASHES = /[\u002D\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;
// Headless Chrome draws WebGL in software and its compositor reads every frame back, which logs
// 'GPU stall due to ReadPixels'. A bare three.js cube with no engine and no game code logs the same
// four notes (checked on 30 Dec 2026), so this one exact note is allowed. Everything else fails.
const HEADLESS_NOTE = /GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels/;
// waits until the driving has run for this many seconds (software drawing runs slower than real time)
const drive = (page, seconds) => page.evaluate((k) => { const t0 = window.nest.stepper.time; return new Promise((r) => { const go = () => (window.nest.stepper.time - t0 >= k ? r() : requestAnimationFrame(go)); go(); }); }, seconds);
const watch = (page) => {
	const bad = [];
	page.on('console', (m) => {
		const t = m.text();
		if (!(m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|gl_|program|THREE/i.test(t)))) return;
		if (HEADLESS_NOTE.test(t)) return;
		bad.push(`${m.type()}: ${t}`);
	});
	page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
	return bad;
};

for (const metre of [60, 430, 740, 1130, 1450, 1650]) {
	test(`screenshot at metre ${metre}`, async ({ page }) => {
		const bad = watch(page);
		await page.goto(`/?shot&s=${metre}`);
		await page.waitForFunction(() => window.nestShotReady === true, null, { timeout: 200000 });
		await page.screenshot({ path: `shots/metre${String(metre).padStart(4, '0')}.png` });
		expect(bad).toEqual([]);
	});
}

test('the bot drives, nitro fires, and nothing errors', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?auto&s=1300&q=low');
	await page.waitForFunction(() => window.nest && document.getElementById('loading').hidden, null, { timeout: 200000 });
	const s0 = await page.evaluate(() => window.nest.c.s);
	await page.waitForTimeout(4000);
	await page.evaluate(() => { window.nest.c.bar = 1; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('KeyN'); // taking over: throttle and nitro
	await page.waitForTimeout(900);
	await page.screenshot({ path: 'shots/nitro.png' });
	const state = await page.evaluate(() => ({ s: window.nest.c.s, burning: window.nest.c.burning, power: window.nest.c.power, v: window.nest.c.v }));
	await page.keyboard.up('KeyN'); await page.keyboard.up('KeyQ');
	// frame time in this browser, for the record: headless software drawing, not a real graphics card
	const ms = await page.evaluate(() => new Promise((done) => { const t = []; let last = performance.now(); const go = (n) => { t.push(n - last); last = n; t.length < 120 ? requestAnimationFrame(go) : done(t.slice(10).reduce((a, b) => a + b, 0)/(t.length - 10)); }; requestAnimationFrame(go); }));
	console.log(`moved from metre ${s0.toFixed(0)} to ${state.s.toFixed(0)}, ${(state.v*3.6).toFixed(0)} km/h, nitro power ${state.power.toFixed(2)}, frame ${ms.toFixed(1)} ms in headless Chromium`);
	expect(state.s).not.toBeCloseTo(s0, 0);
	expect(state.burning).toBe(true);
	expect(bad).toEqual([]);
});

test('no dash characters in visible text, with tuning and debug open', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?shot&s=740');
	await page.waitForFunction(() => window.nestShotReady === true, null, { timeout: 200000 });
	await page.keyboard.press('KeyT'); await page.keyboard.press('F2');
	await page.waitForTimeout(300);
	await page.screenshot({ path: 'shots/tuning.png' });
	const text = await page.evaluate(() => document.body.innerText + ' ' + document.title);
	const found = [...text].filter((ch) => DASHES.test(ch));
	expect(found, `dash characters found in: ${text.split('\n').filter((l) => DASHES.test(l)).join(' | ')}`).toEqual([]);
	expect(bad).toEqual([]);
});

test('keyboard extras: Q throttle, a drift with Space and the right arrow, then N nitro held with them', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?s=150&q=low');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
	const state = () => page.evaluate(() => { const c = window.nest.c; return { v: c.v, drifting: c.drifting, peak: c.driftPeak*180/Math.PI, burning: c.burning, steer: c.steer, throttle: 0 }; });
	await page.keyboard.down('KeyQ'); await page.waitForTimeout(4000); // software drawing is slow: give it time
	const moving = await state();
	await page.evaluate(() => { window.nest.c.v = 30; }); // about 110 km/h, so the drift can start
	await page.keyboard.down('ArrowRight'); await page.keyboard.down('Space'); await drive(page, 1.2);
	const drift = await state();
	await page.keyboard.up('Space');
	await page.evaluate(() => { window.nest.c.bar = 1; });
	await page.keyboard.down('KeyN'); await drive(page, .6);
	const three = await state();
	await page.screenshot({ path: 'shots/keyboardDrift.png' });
	for (const k of ['KeyN', 'ArrowRight', 'KeyQ']) await page.keyboard.up(k);
	console.log(`keys: ${(moving.v*3.6).toFixed(0)} km/h after Q, drift peak ${drift.peak.toFixed(0)}°, with Q, right and N held: steer ${three.steer.toFixed(2)}, nitro ${three.burning}`);
	expect(moving.v).toBeGreaterThan(2);
	expect(drift.peak).toBeGreaterThan(10);
	expect(three.burning).toBe(true); expect(three.steer).toBeGreaterThan(.9);
	expect(bad).toEqual([]);
});

test('keyboard: Q, W, S and an arrow held together all register, and S drifts instead of braking', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?s=150&q=low');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
	await page.evaluate(() => { window.nest.c.v = 30; window.nest.c.bar = 1; }); // about 110 km/h with a full bar
	for (const k of ['KeyQ', 'KeyW', 'KeyS', 'ArrowRight']) await page.keyboard.down(k);
	await drive(page, 1.5);
	const st = await page.evaluate(() => { const { c, stepper } = window.nest, i = stepper.input; return { throttle: i.throttle, nitro: i.nitro, slide: i.slide, steerIn: i.steer, steer: c.steer, drifting: c.drifting, peak: c.driftPeak*180/Math.PI, burning: c.burning, keyBrake: c.keyBrake }; });
	await page.screenshot({ path: 'shots/fourKeys.png' });
	for (const k of ['ArrowRight', 'KeyS', 'KeyW', 'KeyQ']) await page.keyboard.up(k);
	console.log(`Q W S and right held: throttle ${st.throttle}, nitro ${st.nitro}, S ${st.slide}, steer ${st.steer.toFixed(2)}, drifting ${st.drifting} (peak ${st.peak.toFixed(0)}°), burning ${st.burning}, S braking ${st.keyBrake}`);
	expect(st).toMatchObject({ throttle: 1, nitro: true, slide: true, steerIn: 1, burning: true, keyBrake: 0 });
	expect(st.steer).toBeGreaterThan(.9);
	expect(st.peak).toBeGreaterThan(10);
	expect(bad).toEqual([]);
});

test('corner speed: A slows to the bend speed before the hairpin, shows the sign, never speeds up; D does not steer', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?s=370&q=low');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
	// 144 km/h, 30 m before the hairpin: planned at 14 m/s² of braking at most, corner speed starts braking about 40 m before
	await page.evaluate(() => { window.nest.teleport(370); window.nest.c.v = 40; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('KeyA'); await drive(page, 1.2);
	const s = await page.evaluate(() => { const c = window.nest.c, sign = document.querySelector('.cornerSign'); return { v: c.v, target: c.cornerV, shown: !sign.hidden, text: sign.textContent }; });
	await page.screenshot({ path: 'shots/cornerSpeed.png' });
	await page.keyboard.up('KeyQ');
	await drive(page, .5); // keys are applied at the game time they happened, and software drawing lags behind real time
	// A alone from a slow speed: never faster
	await page.evaluate(() => { window.nest.teleport(150); window.nest.c.v = 12; });
	const v0 = await page.evaluate(() => window.nest.c.v); await drive(page, 1);
	const v1 = await page.evaluate(() => window.nest.c.v);
	await page.keyboard.up('KeyA');
	// D: no steering any more
	await page.keyboard.down('KeyD'); await drive(page, .3); const steer = await page.evaluate(() => window.nest.c.steer); await page.keyboard.up('KeyD');
	console.log(`corner speed: ${(s.v*3.6).toFixed(0)} km/h against a target of ${(s.target*3.6).toFixed(0)}, sign "${s.text}"; A alone ${(v0*3.6).toFixed(0)} to ${(v1*3.6).toFixed(0)} km/h; D steer ${steer}`);
	expect(s.target).not.toBeNull(); expect(s.v).toBeLessThan(38); expect(s.v).toBeLessThan(s.target + 1.5);
	expect(s.shown).toBe(true); expect(s.text).toMatch(/^Corner speed\d+ km\/h$/);
	expect(v1).toBeLessThanOrEqual(v0 + .05);
	expect(Math.abs(steer)).toBeLessThan(.01);
	expect(bad).toEqual([]);
});
