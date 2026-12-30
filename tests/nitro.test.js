// Nitro: gain, its cap and bend fade, banking, burning and the drift release kick
import { describe, it, expect } from 'vitest';
import { DT, KMH, params, straightWorld, testWorld, run, createCar } from './helpers.js';
import { nitroGainRate } from '../src/driving/carModel.js';

const P = params();
const report = {};

describe('drift gain', () => {
	it('is a quarter bar per second at 30° and 100 km/h in a bend', () => {
		expect(nitroGainRate(P, 30, 100*KMH, 1)).toBeCloseTo(.25, 3);
	});
	it('one second of the best drift never earns more than one second of boost', () => {
		let most = 0;
		for (let b = 0; b <= 55; b += 1) for (let v = 0; v <= 90; v += 2) most = Math.max(most, nitroGainRate(P, b, v, 1));
		report['most gain per s, in seconds of boost'] = most*P.burnTime;
		expect(most*P.burnTime).toBeLessThan(1);
	});
	it('fades out where the road is nearly straight', () => {
		const w = testWorld([{ len: 100 }, { r: 300, angle: 40 }, { r: 60, angle: 60 }, { len: 100 }]);
		const bendAt = (s) => { const c = createCar(w, { s }); run(c, w, P, DT, {}); return c.bend; };
		expect(bendAt(50)).toBe(0); // straight
		expect(bendAt(150)).toBe(0); // 300 m radius
		expect(bendAt(100 + 210 + 30)).toBe(1); // 60 m radius
	});
	it('zigzag drifting on a straight earns almost nothing, the same drifting in bends earns plenty', () => {
		const zigzag = (w) => {
			const c = createCar(w, { s: 20, v: 110*KMH, bar: 0 });
			run(c, w, P, 12, (car, t) => { const side = Math.floor(t/1.2) % 2 ? -1 : 1, phase = t % 1.2; return { analog: true, throttle: 1, steer: phase < 1 ? side : 0, drift: phase < .15 }; });
			return c.bar + c.pending;
		};
		const straight = zigzag(straightWorld(3000, { barrier: 1e9, roadHalf: 1e9 }));
		const bends = zigzag(testWorld(Array.from({ length: 20 }, (_, i) => ({ r: 50, angle: i % 2 ? -60 : 60 })), { barrier: 1e9, roadHalf: 1e9 }));
		report['12 s of zigzag drifting: bar earned on a straight, in bends'] = [straight, bends];
		expect(straight).toBeLessThan(.03);
		expect(bends).toBeGreaterThan(.5);
	});
});

describe('pending gain', () => {
	const bendWorld = (barrier = 9) => testWorld([{ len: 60 }, { r: 70, angle: 300 }], { barrier });
	it('banks when the drift ends cleanly', () => {
		const w = bendWorld(1e9), c = createCar(w, { s: 50, v: 100*KMH, bar: 0 });
		let pendingSeen = 0;
		run(c, w, P, 2, (car, t) => ({ analog: true, throttle: 1, steer: t < 1.6 ? .6 : 0, drift: t < 1.6 }), (car) => { pendingSeen = Math.max(pendingSeen, car.pending); });
		expect(pendingSeen).toBeGreaterThan(.15);
		expect(c.bar).toBeCloseTo(pendingSeen, 2);
		expect(c.pending).toBe(0);
	});
	it('is lost on a barrier hit, and the hit never empties the bar', () => {
		const w = bendWorld(), c = createCar(w, { s: 50, v: 100*KMH, bar: .5 });
		let pendingSeen = 0, hit = false;
		run(c, w, P, 4, (car, t) => ({ analog: true, throttle: 1, steer: t < .2 ? 1 : -1, drift: true }), (car) => { if (!hit) pendingSeen = Math.max(pendingSeen, car.pending); hit ||= car.contact; if (hit) return false; });
		expect(hit).toBe(true);
		expect(pendingSeen).toBeGreaterThan(0);
		expect(c.pending).toBe(0);
		expect(c.bar).toBeCloseTo(.5, 6);
	});
});

describe('burning', () => {
	it('needs 10 % to start', () => {
		const w = straightWorld();
		const c9 = run(createCar(w, { s: 10, v: 30, bar: .09 }), w, P, .5, { throttle: 1, nitro: true });
		const c10 = run(createCar(w, { s: 10, v: 30, bar: .1 }), w, P, .1, { throttle: 1, nitro: true });
		expect(c9.burning).toBe(false); expect(c9.bar).toBeCloseTo(.09, 6);
		expect(c10.burning).toBe(true);
	});
	it('a full bar lasts 3 s, and release saves the rest', () => {
		const w = straightWorld();
		let t = 0; const c = createCar(w, { s: 10, v: 30, bar: 1 });
		run(c, w, P, 5, { throttle: 1, nitro: true }, (car) => { if (car.burning) t += DT; });
		expect(t).toBeCloseTo(3, 1);
		const d = run(createCar(w, { s: 10, v: 30, bar: 1 }), w, P, 2, (car, s) => ({ throttle: 1, nitro: s < 1 }));
		expect(d.bar).toBeCloseTo(2/3, 1);
	});
	it('firing within half a second of a good drift gives the drift release kick, later does not', () => {
		const kickAfter = (wait) => {
			const w = testWorld([{ len: 60 }, { r: 70, angle: 300 }], { barrier: 1e9 }), c = createCar(w, { s: 50, v: 100*KMH, bar: .5 });
			let kicked = false, endT = null;
			run(c, w, P, 3, (car, t) => {
				if (endT === null && t > 1.2 && !car.drifting) endT = t;
				return { analog: true, throttle: 1, steer: t < 1.2 ? .6 : 0, drift: t < 1.2, nitro: endT !== null && t > endT + wait };
			}, (car) => { kicked ||= car.events.some((e) => e.type === 'driftBoost'); car.events.length = 0; });
			return kicked;
		};
		expect(kickAfter(.3)).toBe(true);
		expect(kickAfter(.8)).toBe(false);
	});
});

describe('a good drift with the bar nearly full', () => {
	// the drift is judged by what it earned, the bar takes only what fits
	for (const bar0 of [.5, .95, 1]) it(`at bar ${bar0.toFixed(2)}: the drift counts, gives its reward and its kick, and banks only what fits`, () => {
		const w = testWorld([{ len: 60 }, { r: 70, angle: 300 }], { barrier: 1e9 }), c = createCar(w, { s: 50, v: 100*KMH, bar: bar0 });
		let endT = null, good = null, kicked = false, overfill = 0, earned = 0;
		run(c, w, P, 2, (car, t) => {
			if (endT === null && t > 1.2 && !car.drifting) endT = t;
			return { analog: true, throttle: 1, steer: t < 1.2 ? .6 : 0, drift: t < 1.2, nitro: endT !== null && t > endT + .2 };
		}, (car) => {
			overfill = Math.max(overfill, car.bar + car.pending - 1);
			if (car.drifting) earned = car.earned;
			for (const e of car.events) { if (e.type === 'goodDrift') good = { gain: e.gain, bar: car.bar }; if (e.type === 'driftBoost') kicked = true; }
			car.events.length = 0;
		});
		expect(good).not.toBeNull();
		expect(good.gain).toBeGreaterThan(.2); // judged by the earned amount, so the reward text is "Great drift"
		expect(good.gain).toBeCloseTo(earned, 2);
		expect(good.bar).toBeCloseTo(Math.min(1, bar0 + good.gain), 6); // only what fits
		expect(overfill).toBeLessThan(1e-9); // the pending stripe never runs past the end of the bar
		expect(kicked).toBe(true);
		report[`good drift at bar ${bar0}: earned, bar after`] = [good.gain, good.bar];
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nNitro:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(3)).join(', ')}`).join('\n')); });
});
