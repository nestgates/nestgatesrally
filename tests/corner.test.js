// The drift grows with the key, and corner speed (A) slows the car for the coming bend without ever speeding it up
import { describe, it, expect } from 'vitest';
import { DT, KMH, DEG, params, testWorld, straightWorld, run, createCar } from './helpers.js';
import { driftAngle } from '../src/driving/carModel.js';
import { createBot } from '../src/driving/bot.js';

const P = params(), report = {};
const bend = () => testWorld([{ len: 60 }, { r: 90, angle: 300 }], { barrier: 1e9, roadHalf: 1e9 });

// S pressed for `hold` seconds with Q and the right arrow held, at 100 km/h: the angle it settles at, and the gain
function press(hold) {
	const w = bend(), c = createCar(w, { s: 50, v: 100*KMH, bar: 0 });
	let peak = 0, earned = 0;
	run(c, w, P, 2.5, (car, t) => ({ analog: false, throttle: 1, steer: 1, slide: t >= .05 && t < .05 + hold }), (car) => { peak = Math.max(peak, Math.abs(driftAngle(car))); earned = Math.max(earned, car.earned); });
	return { peak, earned, settled: Math.abs(driftAngle(c)), drifting: c.drifting };
}

describe('the drift angle grows while the key is held', () => {
	const tap = press(.1), mid = press(.3), long = press(.8);
	it('a 0.1 s tap, a 0.3 s press and a 0.8 s hold give small, middle and big drifts, and each stays where it was left', () => {
		report['drift angle, degrees, after a 0.1 s tap, 0.3 s press, 0.8 s hold'] = [tap.peak, mid.peak, long.peak];
		expect(tap.peak).toBeGreaterThan(13); expect(tap.peak).toBeLessThan(22);
		expect(mid.peak).toBeGreaterThan(23); expect(mid.peak).toBeLessThan(33);
		expect(long.peak).toBeGreaterThan(35); expect(long.peak).toBeLessThanOrEqual(P.angleIn + .5);
		for (const q of [tap, mid, long]) { expect(q.drifting).toBe(true); expect(Math.abs(q.settled - q.peak)).toBeLessThan(1.5); }
	});
	it('small slides earn little nitro, big ones earn more', () => {
		report['nitro earned in 2.4 s of drift, bars: tap, press, hold'] = [tap.earned, mid.earned, long.earned];
		expect(tap.earned).toBeLessThan(mid.earned); expect(mid.earned).toBeLessThan(long.earned);
		expect(long.earned).toBeGreaterThan(tap.earned*2);
	});
	it('the share starts at the slider value and grows to 1 in the slider time', () => {
		const w = bend(), c = createCar(w, { s: 50, v: 100*KMH });
		let atStart = null;
		run(c, w, P, P.shareTime + .2, { analog: true, throttle: 1, steer: 1, drift: true }, (car) => { if (car.drifting && atStart === null) atStart = car.share; });
		expect(atStart).toBeCloseTo(P.shareStart, 1);
		expect(c.share).toBe(1);
	});
});

describe('corner speed', () => {
	it('never speeds the car up: with A alone the car only slows', () => {
		const w = straightWorld(3000), c = createCar(w, { s: 10, v: 30 });
		let up = 0;
		run(c, w, P, 10, { analog: true, corner: true }, (car) => { up = Math.max(up, car.accel); });
		expect(up).toBeLessThanOrEqual(0);
	});
	it('with Q and A held it brakes smoothly for a tight bend and holds the safe speed through it, without a barrier', () => {
		const w = testWorld([{ len: 400 }, { r: 40, angle: 120 }, { len: 300 }]), c = createCar(w, { s: 10, v: 0 });
		let hardest = 0, contact = false, apex = 0, cap = Infinity;
		const steer = createBot(w, P, { speed: 1e9 }); // steers along the middle and keeps Q down
		run(c, w, P, 30, (car) => ({ ...steer(car), throttle: 1, brake: 0, corner: true }), (car) => { hardest = Math.min(hardest, car.accel); contact ||= car.contact; if (car.s > 420 && car.s < 470) apex = Math.max(apex, car.v); if (car.cornerV !== null) cap = Math.min(cap, car.cornerV); if (car.s > 700) return false; });
		report['corner speed into a 40 m bend: highest speed in it km/h, hardest slowing m/s², planned km/h'] = [apex/KMH, -hardest, cap/KMH];
		expect(contact).toBe(false);
		expect(-hardest).toBeLessThan(P.brake*.85); // never a full stamp on the brake
		expect(apex).toBeLessThan(Math.sqrt(P.aLat*40)); // inside what the bend allows
		expect(apex).toBeGreaterThan(Math.sqrt(P.aLat*P.cornerGrip*40)*.9);
		expect(apex).toBeLessThan(Math.sqrt(P.aLat*P.cornerGrip*40)*1.06);
	});
	it('A with S while steering still drifts', () => {
		const w = bend(), c = createCar(w, { s: 50, v: 100*KMH });
		let drifted = false;
		run(c, w, P, 1, { analog: false, throttle: 1, steer: 1, slide: true, corner: true }, (car) => { drifted ||= car.drifting; });
		expect(drifted).toBe(true);
	});
	it('off when not held: no planned speed', () => {
		const w = straightWorld(), c = createCar(w, { s: 10, v: 30 });
		run(c, w, P, .5, { analog: true, throttle: 1 });
		expect(c.cornerV).toBeNull();
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nDrift growth and corner speed:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(2)).join(', ')}`).join('\n')); });
});
void DT; void DEG;
