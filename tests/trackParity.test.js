// The driving road must sit exactly where race.js draws it
import { describe, it, expect } from 'vitest';
import * as T from 'three';
import { POINTS } from '../engine/track.js';
import { catmullRom, roadFromPoints } from '../src/driving/trackModel.js';

describe('track parity with three.js', () => {
	const curve = new T.CatmullRomCurve3(POINTS.map((p) => new T.Vector3(...p)), true, 'centripetal');
	const mine = catmullRom(POINTS);
	it('has the same length, 1752 m', () => {
		expect(mine.length).toBeCloseTo(curve.getLength(), 6);
		expect(mine.length).toBeCloseTo(1751.5, 1);
	});
	it('has the same spaced points, within 1 cm', () => {
		const n = Math.ceil(curve.getLength()/2), P = curve.getSpacedPoints(n);
		let worst = 0;
		P.forEach((p, i) => { const [x, y, z] = mine.samples[i]; worst = Math.max(worst, Math.hypot(p.x - x, p.y - y, p.z - z)); });
		expect(worst).toBeLessThan(.01);
	});
	it('matches race.js track().at(s, d) everywhere, within 1 cm', async () => {
		const R = await import('../engine/race.js');
		const theirs = R.track(POINTS), road = roadFromPoints(POINTS);
		let worst = 0;
		for (let s = 0; s < road.length; s += 3.7) for (const d of [-9, -4, 0, 4, 9]) {
			const p = theirs.at(s, d), [x, y, z] = road.at(s, d);
			worst = Math.max(worst, Math.hypot(p.x - x, p.y - y, p.z - z));
			expect(Math.abs(Math.sin(theirs.heading(s) + road.heading(s)))).toBeLessThan(1e-6);
		}
		expect(worst).toBeLessThan(.01);
	});
	it('finds its place again from a nearby guess', () => {
		const road = roadFromPoints(POINTS);
		for (let s = 1; s < road.length; s += 11.3) for (const d of [-8, -3, 0, 5, 8]) {
			const [x, , z] = road.at(s, d), q = road.locate(x, z, s - 6);
			expect(Math.abs(q.d - d)).toBeLessThan(.02);
			expect(Math.abs(((q.s - s + road.length*1.5) % road.length) - road.length/2)).toBeLessThan(.05);
		}
	});
});
