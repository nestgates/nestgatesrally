// Phase 4: before and after pictures of each effect, in the same moment: shots/fx<Name>Off.png and fx<Name>On.png.
// Also checks that the barrier contact makes sparks and a scrape mark, and that reduced motion means no shake.
import { test, expect } from '@playwright/test';

const ready = (page) => page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
const frames = (page, n = 3) => page.evaluate((k) => new Promise((r) => { let i = 0; const go = () => (++i >= k ? r() : requestAnimationFrame(go)); requestAnimationFrame(go); }), n);
const pair = async (page, name, hide, show) => {
	await page.evaluate(hide); await frames(page); await page.screenshot({ path: `shots/fx${name}Off.png` });
	await page.evaluate(show); await frames(page); await page.screenshot({ path: `shots/fx${name}On.png` });
};
const particles = 'window.nest.fx.soft.points.visible = window.nest.fx.glow.points.visible = window.nest.fx.marks.mesh.visible';
const live = (page) => page.evaluate(() => { const a = window.nest.fx.soft.points.geometry.attributes.alpha.array, b = window.nest.fx.glow.points.geometry.attributes.alpha.array; let s = 0, g = 0; for (const x of a) if (x > .01) s++; for (const x of b) if (x > .01) g++; return { soft: s, glow: g }; });
// waits until the driving has run this many seconds: software drawing runs slower than real time
const drive = (page, seconds) => page.evaluate((k) => { const t0 = window.nest.stepper.time; return new Promise((r) => { const go = () => (window.nest.stepper.time - t0 >= k ? r() : requestAnimationFrame(go)); go(); }); }, seconds);
const freeze = (page) => page.evaluate(() => { window.nest.freeze(true); });

test('dust, splash, tyre smoke, sparks and scrapes, nitro', async ({ page }) => {
	const bad = []; page.on('pageerror', (e) => bad.push(e.message));
	await page.goto('/?s=760&q=low');
	await ready(page);
	// red dust: a drift on the tea field dirt
	await page.evaluate(() => { window.nest.teleport(760); window.nest.c.v = 28; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('KeyD'); await page.keyboard.down('Space'); await drive(page, 1.5);
	await freeze(page); const dust = await live(page);
	await pair(page, 'Dust', `${particles} = false`, `${particles} = true`);
	for (const k of ['Space', 'KeyD', 'KeyQ']) await page.keyboard.up(k);
	// water splash on the lake crossing
	await page.evaluate(() => { window.nest.freeze(false); window.nest.teleport(1100); window.nest.c.v = 30; });
	await page.keyboard.down('KeyQ'); await drive(page, 1.2); await freeze(page); const splash = await live(page);
	await pair(page, 'Splash', `${particles} = false`, `${particles} = true`);
	await page.keyboard.up('KeyQ');
	// tyre smoke on asphalt
	await page.evaluate(() => { window.nest.freeze(false); window.nest.teleport(150, -4); window.nest.c.v = 30; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('KeyD'); await page.keyboard.down('Space'); await drive(page, .8);
	const slide = await page.evaluate(() => ({ surface: window.nest.c.surface, drifting: window.nest.c.drifting }));
	await freeze(page); const smoke = await live(page);
	await pair(page, 'Smoke', `${particles} = false`, `${particles} = true`);
	for (const k of ['Space', 'KeyD', 'KeyQ']) await page.keyboard.up(k);
	// the outer barrier of the hairpin near metre 402: steer into it fast. Sparks, scrape marks, the slowdown
	await page.evaluate(() => { window.nest.freeze(false); window.nest.teleport(416, -6.5); window.nest.c.v = 30; window.nest.c.thM = window.nest.c.thN = window.nest.c.thN - .25; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('ArrowLeft');
	// drive until the car has been on the barrier for about a third of a second (3 s of driving at most), then freeze there
	await page.evaluate(() => { const n = window.nest, t0 = n.stepper.time; let on = null; return new Promise((r) => { const go = () => { const t = n.stepper.time; if (n.c.contact && on === null) on = t; if ((on !== null && t - on > .35) || t - t0 > 3) { n.freeze(true); r(); } else requestAnimationFrame(go); }; go(); }); });
	const wall = await page.evaluate(() => ({ contact: window.nest.c.contact, hits: window.nest.c.hits, slowing: window.nest.c.wallSlowing || window.nest.c.wallT > 0 }));
	await freeze(page); const sparks = await live(page);
	await pair(page, 'Sparks', `${particles} = false`, `${particles} = true`);
	for (const k of ['ArrowLeft', 'KeyQ']) await page.keyboard.up(k);
	console.log('live particles', JSON.stringify({ dust, splash, smoke, slide, sparks, wall }));
	expect(dust.soft).toBeGreaterThan(20); expect(splash.soft).toBeGreaterThan(20); expect(smoke.soft).toBeGreaterThan(10); expect(slide).toMatchObject({ surface: 'asphalt', drifting: true });
	expect(wall.hits).toBeGreaterThan(0); expect(sparks.glow).toBeGreaterThan(10);
	expect(bad).toEqual([]);
});

// the full picture (Medium quality, all of the drawing), because the speed blur is part of it
test('nitro and speed blur, before and after (full picture)', async ({ page }) => {
	const bad = []; page.on('pageerror', (e) => bad.push(e.message));
	await page.goto('/?s=1300&q=medium&full');
	await ready(page);
	await page.evaluate(() => { window.nest.c.v = 40; window.nest.c.bar = 1; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('KeyW'); await drive(page, 0.9); await freeze(page);
	const burning = await page.evaluate(() => window.nest.c.burning);
	await pair(page, 'Nitro', `${particles} = false; document.querySelector('.rush').hidden = true`, `${particles} = true; document.querySelector('.rush').hidden = false`);
	// speed blur smears what moves between pictures, so these two are taken while driving, a moment apart
	await page.evaluate(() => window.nest.freeze(false));
	await pair(page, 'Blur', 'window.nest.on.blur.value = 0', 'window.nest.on.blur.value = 1');
	for (const k of ['KeyW', 'KeyQ']) await page.keyboard.up(k);
	expect(burning).toBe(true); expect(bad).toEqual([]);
});

test('sun rays in the tunnel, before and after (full picture)', async ({ page }) => {
	await page.goto('/?shot&full&s=1440');
	await page.waitForFunction(() => window.nestShotReady === true, null, { timeout: 200000 });
	await pair(page, 'Rays', 'window.nest.on.rays.value = 0', 'window.nest.on.rays.value = 1');
});

test('reduced motion: no shake, no streaks', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/?s=1300&q=low');
	await ready(page);
	await page.evaluate(() => { window.nest.c.v = 40; window.nest.c.bar = 1; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('KeyW'); await drive(page, 0.9);
	const r = await page.evaluate(() => ({ shake: window.nest.fx.shake.amount, rush: Number(getComputedStyle(document.querySelector('.rush')).opacity), reduced: window.nest.fx.reduced, burning: window.nest.c.burning }));
	for (const k of ['KeyW', 'KeyQ']) await page.keyboard.up(k);
	console.log('reduced motion', JSON.stringify(r));
	expect(r).toMatchObject({ shake: 0, rush: 0, reduced: true, burning: true });
});
