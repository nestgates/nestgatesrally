// Drift start, steering, cost and exit: the approved Phase 1 decisions
import { describe, it, expect } from 'vitest';
import { DT, KMH, DEG, params, straightWorld, fieldWorld, run, createCar, stepCar } from './helpers.js';
import { driftAngle } from '../src/driving/carModel.js';
import { wrapAngle } from '../src/driving/trackModel.js';

const P = params();
const report = {};

// settle a drift at a held speed: side +1 right, su from -1 counter to +1 full in
function settledDrift(kmh, su, { grip = 1, seconds = 2.5 } = {}) {
	const w = fieldWorld({ grip, surface: grip < 1 ? 'dirt' : 'asphalt' }), c = createCar(w, { s: 100, v: kmh*KMH });
	run(c, w, P, seconds, (car, t) => { car.v = kmh*KMH; return { analog: true, throttle: 1, steer: t < .15 ? 1 : su, drift: true }; });
	return { c, w };
}
const radiusOf = (c, w, kmh, input, seconds = .5) => { // average path radius, speed held
	let turned = 0;
	run(c, w, P, seconds, (car) => { car.v = kmh*KMH; return input; }, (car) => { turned += car.pathRate*DT; });
	return kmh*KMH*seconds/Math.abs(turned);
};
function gripRadius(kmh, grip = 1) {
	const w = fieldWorld({ grip, surface: grip < 1 ? 'dirt' : 'asphalt' }), c = createCar(w, { s: 100, v: kmh*KMH });
	run(c, w, P, 2, (car) => { car.v = kmh*KMH; return { analog: true, throttle: 1, steer: 1 }; });
	return radiusOf(c, w, kmh, { analog: true, throttle: 1, steer: 1 });
}

describe('leaving a drift', () => {
	for (const analog of [true, false]) it(`leaving a 40° drift with steering released turns the path by 15° or less (${analog ? 'stick' : 'keyboard'})`, () => {
		const { c, w } = settledDrift(100, 1);
		expect(driftAngle(c)).toBeGreaterThan(38);
		const th0 = c.thM, v0 = c.v;
		let endedAt = null, settledAt = null, t = 0, maxTurn = 0;
		run(c, w, P, 1.5, { analog, throttle: 0, steer: 0, drift: false }, (car) => {
			t += DT; maxTurn = Math.max(maxTurn, Math.abs(wrapAngle(car.thM - th0))/DEG);
			if (endedAt === null && !car.drifting) endedAt = t;
			if (endedAt !== null && settledAt === null && Math.abs(driftAngle(car)) < 3) settledAt = t;
		});
		report[`exit from 40°, ${analog ? 'stick' : 'keyboard'}: path turn °, catch s, speed change %`] = [maxTurn, settledAt - endedAt, (c.v/v0 - 1)*100];
		expect(maxTurn).toBeLessThanOrEqual(15);
		expect(settledAt - endedAt).toBeLessThanOrEqual(.45);
	});
	it('the catch costs no sudden speed', () => {
		const { c, w } = settledDrift(100, 1);
		let before = null, after = null;
		run(c, w, P, 1, { analog: true, throttle: 0, steer: 0 }, (car) => { if (car.drifting) before = car.v; else if (after === null && !car.recovering) after = car.v; });
		// coasting alone loses about 0.5 m/s in 0.3 s at this speed; the catch must add almost nothing
		expect(before - after).toBeLessThan(.02*before);
	});
});

describe('drift steering', () => {
	for (const kmh of [80, 100, 150]) it(`at ${kmh} km/h, counter, neutral and full in give three clearly different radii, none tighter than full grip`, () => {
		const radii = [-1, 0, 1].map((su) => { const { c, w } = settledDrift(kmh, su); return radiusOf(c, w, kmh, { analog: true, throttle: 1, steer: su, drift: true }); });
		const grip = gripRadius(kmh);
		report[`${kmh} km/h radii, m: counter, neutral, full in, full grip`] = [...radii, grip];
		expect(radii[0]/radii[1]).toBeGreaterThan(1.2);
		expect(radii[1]/radii[2]).toBeGreaterThan(1.2);
		expect(radii[2]).toBeGreaterThan(grip);
	});
	it('on dirt, full in may match grip but not beat it', () => {
		const { c, w } = settledDrift(80, 1, { grip: .7 });
		const r = radiusOf(c, w, 80, { analog: true, throttle: 1, steer: 1, drift: true }), g = gripRadius(80, .7);
		report['dirt 80 km/h: full in radius, full grip radius, m'] = [r, g];
		expect(r).toBeGreaterThanOrEqual(g*.999);
	});
});

describe('drift costs a little speed', () => {
	it('one second of 30° drift at 100 km/h costs a few km/h more than the clean line', () => {
		const w = fieldWorld(), a = createCar(w, { s: 100, v: 100*KMH }), b = createCar(w, { s: 100, v: 100*KMH });
		run(a, w, P, 1.2, (car, t) => ({ analog: true, steer: t < .15 ? 1 : 1/3, drift: true }));
		run(b, w, P, 1.2, { analog: true, steer: 0 });
		const extra = (b.v - a.v)/KMH;
		report['extra speed lost by 1.2 s of drift, km/h'] = extra;
		expect(extra).toBeGreaterThan(1); expect(extra).toBeLessThan(8);
	});
});

describe('starting a drift', () => {
	const tryStart = (kmh, inputAt, { grip = 1, seconds = .6 } = {}) => {
		const w = straightWorld(2000, { grip, surface: grip < 1 ? 'dirt' : 'asphalt' }), c = createCar(w, { s: 100, v: kmh*KMH });
		let started = false; run(c, w, P, seconds, inputAt, (car) => { started ||= car.drifting; });
		return started;
	};
	it('the drift button starts one above 60 km/h, not below', () => {
		expect(tryStart(70, { analog: true, throttle: 0, steer: .8, drift: true })).toBe(true);
		expect(tryStart(55, { analog: true, throttle: 0, steer: .8, drift: true })).toBe(false); // no throttle, so the speed stays under 60
	});
	it('on dirt the drift button starts one above 45 km/h', () => {
		expect(tryStart(50, { analog: true, throttle: 0, steer: .8, drift: true }, { grip: .7 })).toBe(true);
	});
	it('on gamepad, a quick brake tap while steering with throttle held starts a drift', () => {
		expect(tryStart(100, (c, t) => ({ analog: true, throttle: 1, steer: .8, brake: t > .1 && t < .2 ? 1 : 0 }))).toBe(true);
	});
	it('normal braking into a corner never starts a drift', () => {
		expect(tryStart(120, { analog: true, throttle: 0, steer: .8, brake: 1 }, { seconds: 1.5 })).toBe(false); // held brake, steering
		expect(tryStart(120, (c, t) => ({ analog: true, throttle: 0, steer: .8, brake: t > .1 && t < .2 ? 1 : 0 }))).toBe(false); // a tap without throttle
		expect(tryStart(120, (c, t) => ({ analog: true, throttle: 1, steer: .8, brake: t > .1 && t < .5 ? 1 : 0 }))).toBe(false); // a long press with throttle
		expect(tryStart(120, (c, t) => ({ analog: true, throttle: t < .5 ? 0 : 1, steer: t < .3 ? 0 : .8, brake: t < .3 ? 1 : 0 }))).toBe(false); // brake, then turn in, then throttle
		expect(tryStart(120, (c, t) => ({ analog: true, throttle: 1, steer: 0, brake: t > .1 && t < .2 ? 1 : 0 }))).toBe(false); // a tap without steering
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nDrift:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(2)).join(', ')}`).join('\n')); });
});
