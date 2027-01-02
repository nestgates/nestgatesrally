// Phases 8 and 9 in real browsers: three tabs meet in a portal, race over real direct connections (WebRTC), and one waits on
// the list. The room is the one between tabs (?room=tabs), so no server is needed. Pictures in shots/online
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync('shots/online', { recursive: true });
const watch = (page) => {
	const bad = []; page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
	page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|gl_|program|THREE/i.test(t) && !/GPU stall due to ReadPixels/.test(t))) bad.push(`${m.type()}: ${t}`); });
	return bad;
};
const DASHES = /[\u002D\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/;
const noDashes = async (page) => { const text = await page.evaluate(() => document.body.innerText); expect([...text].filter((ch) => DASHES.test(ch)), text).toEqual([]); };
const draw = (page, on) => page.evaluate((on) => { const r = window.nest.renderer; r.real ??= r.render.bind(r); r.render = on ? r.real : () => {}; }, on);
const snap = async (page, name) => { await draw(page, true); await page.evaluate(() => new Promise((r) => { let i = 0; const go = () => (++i >= 2 ? r() : requestAnimationFrame(go)); requestAnimationFrame(go); })); await page.screenshot({ path: `shots/online/${name}.png` }); await draw(page, false); };
const open = async (context, more = '') => {
	const page = await context.newPage(); page.bad = watch(page);
	await page.addInitScript(() => { try { localStorage.setItem('nestRally.seenControls', 'true'); } catch { /* private */ } });
	await page.goto(`/?q=low&light&room=tabs${more}`); await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 }); await draw(page, false); return page;
};
const click = (page, mode) => page.locator(`[data-mode="${mode}"]`).click();
const state = (page) => page.evaluate(() => { const s = window.nest.net.state; return s && { phase: s.phase, players: s.players.map((p) => p.name), pending: s.pending.map((p) => p.name), settings: s.settings, mine: window.nest.net.mine, direct: window.nest.net.direct }; });
const go = async (page, name, code, mode) => { await click(page, 'online'); await page.locator('[data-mode=name]').fill(name); await page.locator('[data-mode=code]').fill(code); await click(page, mode); };

test('a portal: meet, race each other, wait on the list, race again', async ({ context }) => {
	test.setTimeout(600000);
	const a = await open(context), b = await open(context), c = await open(context, '&portal=DEW4'); // c came by the link, and waits before searching
	await click(a, 'online'); await noDashes(a); await snap(a, 'meet');
	// typing the letters that drive, in a name and a code
	await a.locator('[data-mode=name]').pressSequentially('Aqsa Wedqrs'); expect(await a.locator('[data-mode=name]').inputValue()).toBe('Aqsa Wedqrs');
	await a.locator('[data-mode=code]').fill(''); await a.locator('[data-mode=code]').pressSequentially('de w4'); expect(await a.locator('[data-mode=code]').inputValue()).toBe('DEW4');
	await click(a, 'host'); await go(b, 'Ben', 'dew4', 'find');
	await expect.poll(async () => (await state(b))?.mine, { timeout: 20000 }).toBe('player');
	expect(await state(a)).toMatchObject({ phase: 'lobby', players: ['Aqsa Wedqrs', 'Ben'] });
	await expect(b.locator('[data-mode=start]')).toHaveCount(0); // only the host starts
	await click(a, 'laps_2'); await click(a, 'ai_false');
	await expect.poll(async () => (await state(b)).settings).toMatchObject({ laps: 2, ai: false });
	// another car, chosen in the portal
	await click(b, 'car'); await b.locator('button[data-car=suv]').click(); await expect.poll(() => b.evaluate(() => window.nest.carId), { timeout: 60000 }).toBe('suv'); await click(b, 'back');
	await expect(a.locator('.people')).toContainText('SUV');
	await expect.poll(async () => (await state(a)).direct, { timeout: 20000 }).toEqual([true]); expect((await state(b)).direct).toEqual([true]);
	await noDashes(a); await noDashes(b); await snap(a, 'portal_host'); await snap(b, 'portal_guest');
	await click(a, 'start');
	for (const p of [a, b]) { await p.waitForFunction(() => window.nest.sim?.net, null, { timeout: 20000 }); await p.evaluate(() => window.nest.autopilot()); }
	await a.waitForFunction(() => window.nest.sim.state === 'racing' && window.nest.sim.raceT > 2, null, { timeout: 60000 });
	const apart = await Promise.all([a, b].map((p) => p.evaluate(() => window.nest.sim.raceT - window.nest.net.clock + 1e6))); // the same clock on both
	expect(Math.abs((apart[0] - apart[1]) % 1e6)).toBeLessThan(.3);
	// somebody comes late
	await c.locator('[data-mode=name]').fill('Cleo'); await click(c, 'find');
	await expect.poll(async () => (await state(c))?.mine, { timeout: 20000 }).toBe('pending'); await expect(c.locator('.panel')).toContainText('waiting list'); await noDashes(c); await snap(c, 'waiting');
	await snap(a, 'race');
	// leaving is a choice, pausing is not
	await a.keyboard.press('Escape'); await expect(a.locator('.panel')).toContainText('The race goes on'); await a.keyboard.press('Escape');
	for (const p of [a, b]) await p.waitForFunction(() => document.querySelector('.results'), null, { timeout: 200000 });
	const rows = (p) => p.evaluate(() => window.nest.sim.results().map((r) => [r.name, r.time])); expect(await rows(a)).toEqual(await rows(b)); await noDashes(a); await snap(b, 'results');
	await a.getByRole('button', { name: 'Back to the portal' }).click();
	await expect.poll(async () => (await state(c)).mine, { timeout: 20000 }).toBe('player'); await expect(a.locator('.people.in')).toContainText('Cleo');
	// and again, with all three, straight from the results screen of a guest
	await click(a, 'start'); for (const p of [a, b, c]) await p.waitForFunction(() => window.nest.sim?.net && !window.nest.sim.done && window.nest.sim.cars.length === 3, null, { timeout: 30000 });
	await a.close({ runBeforeUnload: false });
	for (const p of [b, c]) await expect(p.locator('.panel')).toContainText('The host left', { timeout: 30000 });
	for (const p of [a, b, c]) expect(p.bad).toEqual([]);
});

// the account, with the server played by the test: what it answers is what the real one answers
test('an account: make one, earn points, gear up, stay logged in, log out', async ({ context }) => {
	test.setTimeout(400000);
	const db = { points: 0, earned: 0, races: 0, wins: 0, ups: [], calls: [] };
	await context.route('https://*.supabase.co/**', async (r) => {
		const u = new URL(r.request().url()), body = r.request().postDataJSON?.() ?? null; db.calls.push(u.pathname);
		const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, say = (json, status = 200) => r.fulfill({ status, json, headers: cors });
		if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
		if (u.pathname.endsWith('/signup')) return body.password.length < 8 ? say({ why: 'password' }, 400) : say({ ok: true });
		if (u.pathname.endsWith('/token')) return say({ access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u1' } });
		if (u.pathname.endsWith('/players')) return say([{ name: 'Ada', points: db.points, earned: db.earned, races: db.races, wins: db.wins }]);
		if (u.pathname.endsWith('/upgrades')) return say(db.ups);
		if (u.pathname.endsWith('/finish_race')) { db.race = body; db.points += 100; db.races++; return say({ gain: 100, points: db.points, why: null }); }
		if (u.pathname.endsWith('/buy_upgrade')) { db.points -= 100; db.ups = [{ car: body.p_car, part: body.p_part, level: 1 }]; return say({ ok: true, points: db.points, level: 1 }); }
		return say({});
	});
	const a = await open(context);
	await click(a, 'account'); await click(a, 'switch'); await noDashes(a); await snap(a, 'account');
	await a.locator('[data-mode=name]').fill('Ada'); await a.locator('[data-mode=email]').fill('ada@example.com'); await a.locator('[data-mode=password]').fill('short'); await click(a, 'submit');
	await expect(a.locator('.problem')).toContainText('8 characters'); await a.locator('[data-mode=password]').fill('long enough'); await a.keyboard.press('Enter');
	await expect(a.locator('[data-mode=account]')).toContainText('Ada'); await snap(a, 'title');
	await a.evaluate(() => { const n = window.nest; n.start('race', 'easy'); n.run(400); });
	await expect(a.locator('.pointsLine')).toContainText('You earned 100 points', { timeout: 30000 }); await noDashes(a); await snap(a, 'points');
	expect(db.race).toMatchObject({ p_online: false, p_difficulty: 'easy', p_laps: 3, p_cars: 4 }); expect(db.race.p_seconds).toBeGreaterThan(90);
	await a.getByRole('button', { name: 'Menu' }).click(); await click(a, 'garage'); await click(a, 'gear'); await click(a, 'buy_engine');
	await expect(a.locator('.gearRow').first()).toContainText('Level 1 of 5'); await expect(a.locator('[data-mode=buy_engine]')).toBeDisabled(); await noDashes(a); await snap(a, 'gear');
	expect(await a.evaluate(() => { const n = window.nest; n.start('race', 'easy'); const k = n.sim.player.P.accel/n.P.accel; n.toMenu(); return k; })).toBeCloseTo(1.01, 5);
	await a.reload(); await a.waitForFunction(() => window.nestLoaded === true, null, { timeout: 200000 }); await draw(a, false);
	await expect(a.locator('[data-mode=account]')).toContainText('Ada'); // still logged in
	await click(a, 'account'); await click(a, 'logout'); await expect(a.locator('[data-mode=account]')).toHaveText('Log in');
	expect(await a.evaluate(() => localStorage.getItem('nestRally.session'))).toBe('null');
	expect(a.bad.filter((t) => !/status of 400/.test(t))).toEqual([]);
});
