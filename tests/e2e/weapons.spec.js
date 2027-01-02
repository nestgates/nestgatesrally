// Phase 7 in a real browser: choosing a car, the weapon keys, the display and the warnings. Pictures in shots/weapons
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync('shots/weapons', { recursive: true });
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
// software drawing takes about a second a picture, so the picture is only drawn when one is taken
const draw = (page, on) => page.evaluate((on) => { const r = window.nest.renderer; r.real ??= r.render.bind(r); r.render = on ? r.real : () => {}; }, on);
const snap = async (page, name) => { await draw(page, true); await frames(page, 2); await page.screenshot({ path: `shots/weapons/${name}.png` }); await draw(page, false); };
const frames = (page, n = 3) => page.evaluate((k) => new Promise((r) => { let i = 0; const go = () => (++i >= k ? r() : requestAnimationFrame(go)); requestAnimationFrame(go); }), n);
// a race under way, the player in the hands of the keys, with the first rival `gap` metres ahead on a straight
const stage = (page, { s = 100, gap = 45, missiles = 2, mines = 2 } = {}) => page.evaluate(([s, gap, missiles, mines]) => {
	const n = window.nest; n.start('race', 'normal'); n.run(12);
	const sim = n.sim, me = sim.player; me.driver = null; n.pack(s); n.freeze(false);
	const [a, ...rest] = sim.cars.filter((c) => c !== me), at = (car, s, d, v) => { n.teleport(s, d); const c = { ...me.c, v }; Object.assign(car.c, c); };
	at(a, s + gap, 3, 40); rest.forEach((c, i) => at(c, s + gap + 200 + i*25, i ? -6 : 6, 42)); n.teleport(s, 0); me.c.v = 40;
	sim.items.missiles.length = sim.items.mines.length = 0;
	for (const c of sim.cars) { c.missiles = c.mines = 0; c.shieldT = c.stunT = 0; c.lockT = 0; c.locked = false; }
	me.missiles = missiles; me.mines = mines;
}, [s, gap, missiles, mines]);
// stop the picture and step the race, with the keys that are down, until something happens: drawing every step in software
// would take many minutes. Then a few pictures are drawn of that moment
const until = async (page, test) => {
	await page.evaluate((src) => { const n = window.nest, f = new Function('sim', `return ${src}`); n.freeze(true); let i = 0; while (!f(n.sim)) { n.run(1/120, true); if (i++ > 120*20) throw new Error(`never: ${src}`); } }, test);
	await frames(page);
};
// keys reach the race only while the page's own loop runs
const hold = async (page, ...keys) => { for (const k of keys) await page.keyboard.down(k); await page.evaluate(() => window.nest.freeze(false)); await frames(page, 2); await page.evaluate(() => window.nest.freeze(true)); };
// a real key press, through the page's own loop
const press = async (page, key, done) => { await page.evaluate(() => window.nest.freeze(false)); await page.keyboard.down(key); await page.waitForFunction((src) => new Function('sim', `return ${src}`)(window.nest.sim), done, { timeout: 60000 }); await page.keyboard.up(key); };

test('the garage: six free cars, the choice is kept, the keyboard works', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low'); await loaded(page); await draw(page, false);
	await snap(page, 'title'); await noDashes(page);
	await page.locator('button[data-mode=garage]').click();
	await expect(page.locator('.garageList button')).toHaveCount(6);
	for (const id of ['gt', 'muscle', 'city', 'suv', 'pickup', 'hatch']) {
		await page.locator(`button[data-car=${id}]`).click();
		await expect(page.locator(`button[data-car=${id}]`)).toHaveAttribute('aria-pressed', 'true');
		expect(await page.evaluate(() => [window.nest.carId, window.nest.garage.id])).toEqual([id, id]);
		await frames(page, 4); await snap(page, `garage_${id}`); await noDashes(page);
	}
	await page.locator('button[data-car=gt]').focus(); await page.keyboard.press('Enter');
	await expect(page.locator('button[data-car=gt]')).toHaveAttribute('aria-pressed', 'true');
	await page.locator('button[data-mode=back]').click();
	await expect(page.locator('button[data-mode=garage]')).toHaveText('Car: GT');
	await page.locator('button[data-mode=weapons]').click();
	await expect(page.locator('button[data-mode=weapons]')).toHaveText('Weapons: Off');
	await page.reload(); await loaded(page); await draw(page, false);
	await expect(page.locator('button[data-mode=garage]')).toHaveText('Car: GT');
	await expect(page.locator('button[data-mode=weapons]')).toHaveText('Weapons: Off');
	expect(await page.evaluate(() => { window.nest.start('race', 'easy'); const s = window.nest.sim; return { items: s.items, top: +(s.player.P.vTop/window.nest.P.vTop).toFixed(3), shown: window.nest.garage.id }; })).toEqual({ items: null, top: 1.04, shown: 'gt' });
	await expect(page.locator('.arms')).toBeHidden();
	expect(bad).toEqual([]);
});

test('missile: lock, E fires, it hits', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low'); await loaded(page); await draw(page, false);
	await stage(page, { s: 185, gap: 60 }); await until(page, 'sim.player.c.s > 190'); await snap(page, 'pickups');
	await stage(page); await until(page, 'sim.player.locked'); await expect(page.locator('.lockBox')).toBeVisible(); await expect(page.locator('.lockText')).toHaveText('Locked'); await snap(page, 'locked'); await noDashes(page);
	await press(page, 'KeyE', 'sim.items.missiles.length === 1');
	expect(await page.evaluate(() => window.nest.sim.player.missiles)).toBe(1); // one press, one missile
	await page.evaluate(() => { Object.defineProperty(window.nest.sim.items.missiles[0].target.ai, 'dodgeT', { get: () => 0, set() {} }); }); // rivals dodge some of them: not this time
	await until(page, 'sim.items.missiles[0]?.age > .2'); await snap(page, 'missile');
	await until(page, 'sim.cars.some((c) => !c.player && c.struck > 0 && sim.items.t - c.hitAt > .1)'); await page.evaluate(() => window.nest.freeze(false)); await frames(page, 2); await snap(page, 'hit');
	expect(bad).toEqual([]);
});

test('mine: D fires, it lands and waits', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low'); await loaded(page); await draw(page, false);
	await stage(page, { gap: 90 }); await press(page, 'KeyD', 'sim.items.mines.length === 1');
	expect(await page.evaluate(() => window.nest.sim.player.mines)).toBe(1);
	await until(page, 'sim.items.mines.some((q) => !q.flying)'); await page.evaluate(() => { const n = window.nest, q = n.sim.items.mines[0]; n.teleport(q.s - 13, q.d - 2.6); }); await snap(page, 'mine');
	await page.evaluate(() => { const s = window.nest.sim; s.items.mines[0].owner = s.cars.find((c) => !c.player); }); await frames(page); await snap(page, 'mine_rival'); // a rival's is marked as a danger
	await page.evaluate(() => { const n = window.nest, q = n.sim.items.mines[0]; n.teleport(q.s - 13, q.d); });
	await until(page, 'sim.player.struck > 0'); expect(await page.evaluate(() => window.nest.sim.items.mines.length)).toBe(0);
	expect(bad).toEqual([]);
});

test('a missile from behind: warning, Dodge now, a drift shakes it off', async ({ page }) => {
	const bad = watch(page);
	await page.goto('/?q=low'); await loaded(page); await draw(page, false);
	await stage(page);
	await page.evaluate(() => { const n = window.nest, s = n.sim, me = s.player, r = s.cars.find((c) => !c.player); n.teleport(100, 0); Object.assign(r.c, { ...me.c, v: 40 }); n.teleport(215, 0); me.c.v = 40; for (const c of s.cars) c.missiles = 0; r.missiles = 1; r.ai.missileWait = 0; n.freeze(true); });
	await hold(page, 'KeyQ');
	await until(page, 'sim.items.incoming(sim.player)?.age > .1'); await expect(page.locator('.incomingText')).toHaveText('Missile behind you'); await snap(page, 'warning'); await noDashes(page);
	await until(page, 'sim.items.incoming(sim.player)?.open'); await expect(page.locator('.incomingText')).toHaveText('Dodge now: drift or swerve'); await snap(page, 'dodgeNow'); await noDashes(page);
	await hold(page, 'ArrowRight', 'Space');
	await until(page, '!sim.items.missiles.length'); expect(await page.evaluate(() => window.nest.sim.player.struck)).toBe(0); await snap(page, 'dodged');
	expect(bad).toEqual([]);
});
