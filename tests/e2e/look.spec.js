// Before and after pictures for the polish round, always from the same cameras: shots/look/<name>_<LOOK>.png.
// LOOK=before for the old pictures, anything else (default after) for the new ones. The full Medium picture.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const TAG = process.env.LOOK ?? 'after';
// ONLY=village,car: just the pictures whose names start with these
const ONLY = process.env.ONLY?.split(',');
const wanted = (name) => !ONLY || ONLY.some((k) => name.startsWith(k));
mkdirSync('shots/look', { recursive: true });
const frames = (page, n = 4) => page.evaluate((k) => new Promise((r) => { let i = 0; const go = () => (++i >= k ? r() : requestAnimationFrame(go)); requestAnimationFrame(go); }), n);
const drive = (page, seconds) => page.evaluate((k) => { const t0 = window.nest.stepper.time; return new Promise((r) => { const go = () => (window.nest.stepper.time - t0 >= k ? r() : requestAnimationFrame(go)); go(); }); }, seconds);
const snap = (page, name) => page.screenshot({ path: `shots/look/${name}_${TAG}.png` });

// a camera from the car: f metres forward, s to the side, u up; looking at a point given the same way
const VIEWS = {
	chase: null,
	side: [0, 5.2, 1.1, 0, 0, .55],
	front: [6.2, 2.6, 1.4, 0, 0, .6],
	high: [-3.2, 2.4, 4.6, .5, 0, .3],
	left: [0, 0, 2.6, 30, -40, 0],
	right: [0, 0, 2.6, 30, 40, 0],
	leftLow: [0, -2, 1.5, 6, -14, 1.2],
	rightLow: [0, 2, 1.5, 6, 14, 1.2],
	skyward: [-5, 0, 2.2, 120, 0, 12],
};
async function look(page, s, view, d = 0) {
	await page.evaluate(([s, d, v]) => {
		const n = window.nest; n.teleport(s, d);
		n.view(v ? (cam, r) => {
			const fx = Math.cos(r.thN), fz = Math.sin(r.thN), sx = -fz, sz = fx;
			cam.position.set(r.x + fx*v[0] + sx*v[1], r.y + v[2], r.z + fz*v[0] + sz*v[1]);
			cam.lookAt(r.x + fx*v[3] + sx*v[4], r.y + v[5], r.z + fz*v[3] + sz*v[4]);
			cam.fov = 58; cam.updateProjectionMatrix();
		} : null);
	}, [s, d, view ? VIEWS[view] : null]);
	await frames(page, 6);
}

test('look: the same cameras round the circuit', async ({ page }) => {
	test.setTimeout(1800000);
	await page.goto('/?shot&full&q=medium&s=200');
	await page.waitForFunction(() => window.nestShotReady === true, null, { timeout: 200000 });
	const list = [
		['car_chase', 200, 'chase'], ['car_side', 200, 'side'], ['car_front', 200, 'front'], ['car_high', 200, 'high'],
		['village_chase', 1100, 'chase'], ['village_left', 1110, 'left'], ['village_right', 1110, 'right'],
		['crowd_chase', 30, 'chase'], ['crowd_left', 55, 'leftLow'], ['crowd_right', 115, 'rightLow'],
		['trees_chase', 1290, 'chase'], ['trees_left', 1320, 'leftLow'], ['trees_right', 1320, 'rightLow'],
		['road_chase', 300, 'chase'], ['road_hill', 560, 'chase'], ['road_final', 1600, 'chase'],
		['sky_tea', 740, 'chase'], ['sky_wide', 700, 'skyward'],
		['boards_left', 150, 'leftLow'], ['boards_right', 150, 'rightLow'], ['boards_hairpin', 395, 'chase'],
	];
	for (const [name, s, view] of list.filter(([n]) => wanted(n))) { await look(page, s, view); await snap(page, name); }
});

test('look: dust on the tea field and barrier sparks, frozen in the same moment', async ({ page }) => {
	test.setTimeout(1800000);
	test.skip(!wanted('dust') && !wanted('sparks'));
	await page.goto('/?s=760&q=medium&full');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
	await page.evaluate(() => { window.nest.teleport(760); window.nest.c.v = 28; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('ArrowRight'); await page.keyboard.down('Space'); await drive(page, 1.5); await page.evaluate(() => window.nest.freeze(true));
	await frames(page); await snap(page, 'dust_chase');
	await page.evaluate(() => { const r0 = { ...window.nest.c }; window.nest.view((cam) => { const fx = Math.cos(r0.thN), fz = Math.sin(r0.thN); cam.position.set(r0.x - fx*2 - fz*5, r0.y + 1.2, r0.z - fz*2 + fx*5); cam.lookAt(r0.x - fx*1.5, r0.y + .5, r0.z - fz*1.5); cam.fov = 58; cam.updateProjectionMatrix(); }); });
	await frames(page); await snap(page, 'dust_side');
	for (const k of ['Space', 'ArrowRight', 'KeyQ']) await page.keyboard.up(k);
	await page.evaluate(() => { window.nest.view(null); window.nest.freeze(false); window.nest.teleport(416, -11.5); window.nest.c.v = 30; window.nest.c.thM = window.nest.c.thN = window.nest.c.thN - .25; });
	await page.keyboard.down('KeyQ'); await page.keyboard.down('ArrowLeft');
	await page.evaluate(() => { const n = window.nest, t0 = n.stepper.time; let on = null; return new Promise((r) => { const lit = () => { let c = 0; for (const x of n.fx.glow.points.geometry.attributes.alpha.array) if (x > .05) c++; return c; }; const go = () => { const t = n.stepper.time; if (n.c.contact && on === null) on = t; if ((on !== null && t - on > .2 && lit() > 18) || t - t0 > 12) { n.freeze(true); r(); } else requestAnimationFrame(go); }; go(); }); });
	await frames(page); await snap(page, 'sparks_chase');
	await page.evaluate(() => { const r0 = { ...window.nest.c }; window.nest.view((cam) => { const fx = Math.cos(r0.thN), fz = Math.sin(r0.thN); cam.position.set(r0.x - fx*4 + fz*1.5, r0.y + 1.6, r0.z - fz*4 - fx*1.5); cam.lookAt(r0.x - fx*1 - fz*1.5, r0.y + .5, r0.z - fz*1 + fx*1.5); cam.fov = 58; cam.updateProjectionMatrix(); }); });
	await frames(page); await snap(page, 'sparks_close');
	for (const k of ['ArrowLeft', 'KeyQ']) await page.keyboard.up(k);
});

test('look: title, settings, controls', async ({ page }) => {
	test.skip(!wanted('menu'));
	await page.goto('/?q=low');
	await page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 200000 });
	await page.waitForTimeout(400); await snap(page, 'menu_title');
	await page.locator('button[data-mode=settings]').click(); await page.waitForTimeout(200); await snap(page, 'menu_settings');
	await page.locator('button[data-mode=back]').click();
	await page.locator('button[data-mode=controls]').click(); await page.waitForTimeout(200); await snap(page, 'menu_controls');
	expect(true).toBe(true);
});
