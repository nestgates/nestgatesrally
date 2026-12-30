// A chase camera picture every 100 m round the lap: each must show readable NEST Gates branding (looked at by eye),
// and the camera must stay inside the barriers. Pictures go to shots/lap*.png
import { test, expect } from '@playwright/test';

test('a picture every 100 m round the lap', async ({ page }) => {
	const bad = [];
	page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
	page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
	await page.goto('/?shot&s=0');
	await page.waitForFunction(() => window.nestShotReady === true, null, { timeout: 200000 });
	const outside = [];
	for (let s = 0; s < 1752; s += 100) {
		await page.evaluate((m) => window.nest.teleport(m), s);
		await page.waitForTimeout(250);
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		const cam = await page.evaluate(() => { const p = window.nest.camera.position, w = window.nest.world.road.locate(p.x, p.z, window.nest.c.s - 6); return { d: w.d }; });
		if (Math.abs(cam.d) > 8.4) outside.push(`${s}: ${cam.d.toFixed(1)}`);
		await page.screenshot({ path: `shots/lap${String(s).padStart(4, '0')}.png` });
	}
	const info = await page.evaluate(() => ({ ...window.nest.renderer.info.render, ...window.nest.scenery }));
	console.log('last frame:', JSON.stringify(info));
	expect(outside).toEqual([]);
	expect(bad).toEqual([]);
});
