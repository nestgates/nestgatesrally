// Barriers forgive: speed kept = max(0.25, cos α·(1 − 0.25·sin α))
import { describe, it, expect } from 'vitest';
import { DT, KMH, DEG, params, straightWorld, run, createCar } from './helpers.js';
import { wrapAngle } from '../src/driving/trackModel.js';

const P = params();
const report = {};
const expected = (a) => Math.max(.25, Math.cos(a)*(1 - .25*Math.sin(a)));

// a car heading outward to the right at angle deg, at kmh
function hitAt(deg, kmh, input = { analog: true, throttle: 0 }) {
	const w = straightWorld(2000), c = createCar(w, { s: 100, d: 6, v: kmh*KMH });
	c.thN = c.thM = deg*DEG;
	let before = null, hit = null;
	run(c, w, P, 2, input, (car) => { const e = car.events.find((q) => q.type === 'hit'); if (e && !hit) hit = { ...e, v: car.v, thM: car.thM }; if (!hit) before = car.v; car.events.length = 0; if (hit) return false; });
	return { c, w, before, hit };
}

describe('impacts', () => {
	for (const [deg, kmh] of [[10, 150], [30, 150], [60, 100], [90, 60]]) it(`at ${deg}° and ${kmh} km/h the speed kept follows the formula`, () => {
		const { before, hit } = hitAt(deg, kmh);
		expect(hit).not.toBeNull();
		report[`${deg}° at ${kmh} km/h: speed kept, formula`] = [hit.v/before, expected(deg*DEG)];
		expect(hit.v/before).toBeCloseTo(expected(deg*DEG), 2);
	});
	it('a glancing 10° hit loses about 6 %', () => {
		const { before, hit } = hitAt(10, 150);
		expect(1 - hit.v/before).toBeGreaterThan(.04); expect(1 - hit.v/before).toBeLessThan(.08);
	});
	it('a head on hit keeps a quarter of the speed and points the car back along the road', () => {
		const { before, hit } = hitAt(90, 60);
		expect(hit.v/before).toBeCloseTo(.25, 2);
		expect(Math.abs(wrapAngle(hit.thM))/DEG).toBeLessThan(10);
		expect(wrapAngle(hit.thM)).toBeLessThan(0); // turned back towards the road (left of the road heading)
	});
	it('no sticking: after a head on hit, throttle alone takes the car off the barrier', () => {
		const { c, w } = hitAt(90, 60, { analog: true, throttle: 1 });
		run(c, w, P, 1.5, { analog: true, throttle: 1 });
		expect(Math.abs(c.d)).toBeLessThan(7);
		expect(c.v/KMH).toBeGreaterThan(30);
	});
	it('no passing through at 280 km/h', () => {
		const w = straightWorld(4000), c = createCar(w, { s: 100, d: 0, v: 280*KMH });
		c.thN = c.thM = 25*DEG;
		let worst = 0;
		run(c, w, P, 2, { analog: true, throttle: 1 }, (car) => { worst = Math.max(worst, Math.abs(car.d)); });
		expect(worst).toBeLessThanOrEqual(8);
		expect(Number.isFinite(c.x + c.z + c.v)).toBe(true);
	});
	it('scraping along a barrier while steering into it costs speed but never stops the car', () => {
		const w = straightWorld(4000), c = createCar(w, { s: 100, d: 7.5, v: 150*KMH });
		c.thN = c.thM = 3*DEG;
		run(c, w, P, 2, { analog: true, throttle: 1, steer: .3 });
		report['2 s scraping at 150 km/h, steering into the wall: km/h left'] = c.v/KMH;
		expect(c.v/KMH).toBeGreaterThan(100);
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nBarriers:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(3)).join(', ')}`).join('\n')); });
});
