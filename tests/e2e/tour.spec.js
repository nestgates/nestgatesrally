// A picture every 100 m round the lap from the chase camera (shots/tour/m0000.png and on), and three checks on the
// whole scene: the camera stays inside the barriers, nothing stands on the road between the barriers, every 100 m has scenery on both sides (no empty
// stretch), and textured boards (the branding) are counted per 100 m to check by eye. Writes shots/tour/tour.json.
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const ready = (page) => page.waitForFunction(() => window.nest && window.nestLoaded === true, null, { timeout: 300000 });
const frames = (page, n = 3) => page.evaluate((k) => new Promise((r) => { let i = 0; const go = () => (++i >= k ? r() : requestAnimationFrame(go)); requestAnimationFrame(go); }), n);

test('a picture every 100 m, nothing on the road, no empty stretch, branding all the way round', async ({ page }) => {
	test.setTimeout(2400000);
	const bad = []; page.on('pageerror', (e) => bad.push(e.message));
	await page.goto(`/?s=60&q=${process.env.Q ?? 'medium'}${process.env.WIDTH ? `&width=${process.env.WIDTH}` : ''}`);
	await ready(page);
	// every object in the scene, by world position, placed on the road: s along the lap, d from the middle
	const scan = await page.evaluate(() => {
		const n = window.nest, road = n.world.road, B = n.world.surf.barrier, L = road.length;
		const found = { blocking: [], near: Array.from({ length: Math.ceil(L/100) }, () => ({ left: 0, right: 0, brand: 0 })) };
		// a rough place on the lap for a point, from samples every 4 m
		const samples = []; for (let s = 0; s < L; s += 4) { const [x, , z] = road.at(s); samples.push([s, x, z]); }
		const place = (x, z) => { let best = 1e12, bs = 0; for (const [s, px, pz] of samples) { const q = (px - x)**2 + (pz - z)**2; if (q < best) { best = q; bs = s; } } return road.locate(x, z, bs); };
		const m = new (n.camera.matrixWorld.constructor)();
		const brandy = (o) => !!o.material?.map; // textured: boards, banners, flags, arches
		// stands up: taller than 0.3 m (kerbs, lines, arrows and marks lie flat on the road)
		const tall = (o) => { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox.max.y - g.boundingBox.min.y > .3; };
		const cars = (n.sim?.cars ?? []).map((k) => [k.c.x, k.c.z]);
		n.scene.updateMatrixWorld(true);
		n.scene.traverse((o) => {
			if (!o.isMesh || !o.visible || o === n.circuit.land) return;
			const list = [];
			if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); list.push([m.elements[12], m.elements[13], m.elements[14]]); }
			else { const e = o.matrixWorld.elements; list.push([e[12], e[13], e[14]]); }
			const big = o.geometry?.boundingSphere ?? (o.geometry?.computeBoundingSphere(), o.geometry?.boundingSphere);
			if (!big || big.radius > 60) return; // road strips, land, tunnel shell, sky
			for (const [x, y, z] of list) {
				if (Math.hypot(x, z) > 420) continue;
				const p = place(x, z), k = Math.floor(((p.s % L) + L) % L/100), d = Math.abs(p.d);
				if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
				const overhead = y + o.geometry.boundingBox.min.y > road.height(p.s) + 4.5; // a hanging board, a tunnel roof
				const car = cars.some(([cx, cz]) => (cx - x)**2 + (cz - z)**2 < 25); // the cars themselves
				if (d < B - .6 && big.radius < 4 && tall(o) && !overhead && !car) found.blocking.push({ s: Math.round(p.s), d: +p.d.toFixed(1), name: o.name || o.geometry.type, r: +big.radius.toFixed(1) });
				if (d > B && d < B + 70 && found.near[k]) { found.near[k][p.d > 0 ? 'right' : 'left']++; if (brandy(o)) found.near[k].brand++; }
			}
		});
		return found;
	});
	mkdirSync('shots/tour', { recursive: true });
	const L = await page.evaluate(() => window.nest.world.road.length), outside = [];
	for (let s = 0; s < L; s += 100) {
		await page.evaluate((m) => { window.nest.freeze(false); window.nest.teleport(m, 0); }, s);
		await frames(page, 4);
		await page.evaluate(() => window.nest.freeze(true));
		const cam = await page.evaluate(() => { const n = window.nest, p = n.camera.position; return { d: n.world.road.locate(p.x, p.z, n.c.s - 6).d, B: n.world.surf.barrier }; });
		if (Math.abs(cam.d) > cam.B - .6) outside.push(`${s}: ${cam.d.toFixed(1)}`);
		await frames(page, 2);
		await page.screenshot({ path: `shots/tour/m${String(s).padStart(4, '0')}.png` });
	}
	writeFileSync('shots/tour/tour.json', JSON.stringify(scan, null, 1));
	console.log('blocking', JSON.stringify(scan.blocking.slice(0, 30)));
	console.log('per 100 m, objects left, right, branded', scan.near.map((q, i) => `${i*100}: ${q.left} ${q.right} ${q.brand}`).join(' | '));
	expect(bad).toEqual([]);
	expect(outside).toEqual([]);
	expect(scan.blocking).toEqual([]);
	for (const q of scan.near) { expect(q.left).toBeGreaterThan(3); expect(q.right).toBeGreaterThan(3); }
});
