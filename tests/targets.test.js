// The driving targets from GameBrief.md section 4
import { describe, it, expect } from 'vitest';
import { DT, KMH, DEG, params, straightWorld, fieldWorld, testWorld, run, createCar, stepCar } from './helpers.js';
import { driftAngle } from '../src/driving/carModel.js';
import { createBot } from '../src/driving/bot.js';
import { pathRoad } from '../src/driving/trackModel.js';
import { makeSurfaces } from '../src/driving/surfaces.js';

const P = params();
const report = {};

describe('speed targets', () => {
	it('0 to 100 km/h takes 2.0 to 2.6 s', () => {
		const w = straightWorld(), c = createCar(w, { s: 10 });
		let t = 0; while (c.v < 100*KMH) { stepCar(c, { throttle: 1 }, DT, P, w); t += DT; }
		report['0 to 100 km/h, s'] = t;
		expect(t).toBeGreaterThanOrEqual(2.0); expect(t).toBeLessThanOrEqual(2.6);
	});
	it('top speed without nitro is 220 to 235 km/h', () => {
		const w = straightWorld(), c = run(createCar(w, { s: 10 }), w, P, 60, { throttle: 1 });
		report['Top speed, km/h'] = c.v/KMH;
		expect(c.v/KMH).toBeGreaterThanOrEqual(220); expect(c.v/KMH).toBeLessThanOrEqual(235);
	});
	it('top speed with nitro is 265 to 290 km/h', () => {
		const w = straightWorld(12000), c = run(createCar(w, { s: 10 }), w, P, 60, (car) => { car.bar = 1; return { throttle: 1, nitro: true }; });
		report['Top speed with nitro, km/h'] = c.v/KMH;
		expect(c.v/KMH).toBeGreaterThanOrEqual(265); expect(c.v/KMH).toBeLessThanOrEqual(290);
	});
	it('200 to 260 km/h with nitro takes under 3 s, within one full bar', () => {
		const w = straightWorld(), c = createCar(w, { s: 10, v: 200*KMH, bar: 1 });
		let t = 0; while (c.v < 260*KMH && t < 10) { stepCar(c, { throttle: 1, nitro: true }, DT, P, w); t += DT; }
		report['200 to 260 km/h with nitro, s'] = t;
		expect(t).toBeLessThan(3);
		expect(c.bar).toBeGreaterThan(0); // one full bar was enough
	});
});

// a 25 m radius bend, 180 degrees, between straights
const bendWorld = () => testWorld([{ len: 120 }, { r: 25, angle: 180 }, { len: 150 }]);
function driveBend(drift) {
	const w = bendWorld(), c = createCar(w, { s: 20, v: 80*KMH });
	const bot = createBot(w, P, { speed: 80*KMH, drift: drift ? (car) => car.s > 105 && car.s < 125 : undefined });
	let touched = false, minV = 1e9, drifted = 0, maxD = 0;
	run(c, w, P, 20, bot, (car) => {
		touched ||= car.contact;
		if (car.s > 120 && car.s < 120 + 25*Math.PI) { minV = Math.min(minV, car.v); maxD = Math.max(maxD, Math.abs(car.d)); if (car.drifting) drifted += DT; }
		if (car.s > 290) return false;
	});
	return { touched, minV: minV/KMH, drifted, maxD, end: c.s };
}
describe('the tightest bend', () => {
	it('a 25 m bend at 80 km/h is driven by grip without touching a barrier', () => {
		const r = driveBend(false);
		report['25 m bend by grip: lowest km/h, widest metres off centre'] = [r.minV, r.maxD];
		expect(r.touched).toBe(false); expect(r.end).toBeGreaterThan(280); expect(r.minV).toBeGreaterThan(75);
	});
	it('a 25 m bend at 80 km/h is driven by drift without touching a barrier', () => {
		const r = driveBend(true);
		report['25 m bend by drift: lowest km/h, seconds drifting, widest metres off centre'] = [r.minV, r.drifted, r.maxD];
		expect(r.drifted).toBeGreaterThan(1); expect(r.touched).toBe(false); expect(r.end).toBeGreaterThan(280);
	});
});

describe('never spins', () => {
	const speeds = [60, 100, 150, 200, 260];
	for (const surface of [['asphalt', 1], ['dirt', .7]]) for (const drift of [false, true]) for (const kmh of speeds) {
		it(`full steering for 10 s at ${kmh} km/h on ${surface[0]}, drift ${drift ? 'on' : 'off'}: angle stays at or under 50°`, () => {
			const w = fieldWorld({ grip: surface[1] }), c = createCar(w, { s: 100, v: kmh*KMH, bar: 1 });
			let worst = 0;
			run(c, w, P, 10, (car, t) => {
				const flip = drift && Math.floor(t) % 3 === 2 ? -1 : 1; // also flick the other way now and then
				if (kmh > 230) car.bar = 1;
				return { throttle: 1, steer: flip, analog: true, drift, nitro: kmh > 230 };
			}, (car) => { worst = Math.max(worst, Math.abs(driftAngle(car))); });
			expect(worst).toBeLessThanOrEqual(50 + 1e-9);
		});
	}
});

describe('same inputs at different picture rates', () => {
	it('30 and 144 pictures per second give the same result within one step', async () => {
		const { createStepper } = await import('../src/driving/stepper.js');
		const { thousandHills } = await import('../src/driving/world.js');
		// a script of key changes, in milliseconds
		const script = [[0, { throttle: 1 }], [1700, { steer: 1 }], [2300, { steer: 0 }], [3100, { steer: -1, drift: true }], [3350, { drift: false }], [4600, { steer: 0 }], [5200, { nitro: true }], [6400, { nitro: false, steer: .0 }], [7000, { brake: 1, throttle: 0 }], [7600, { brake: 0, throttle: 1, steer: 1 }], [9900, { steer: 0 }]];
		const play = (fps) => {
			const w = thousandHills(), c = createCar(w, { s: 90 }), Pp = params({ assist: 1 });
			const st = createStepper({ step: (dt, input) => stepCar(c, input, dt, Pp, w), input: { throttle: 0, brake: 0, steer: 0 } });
			let k = 0; const end = 12000;
			for (let f = 0; f*1000/fps <= end; f++) {
				const now = f*1000/fps;
				while (k < script.length && script[k][0] <= now) { const [at, change] = script[k++]; st.push(at, (inp) => Object.assign(inp, change)); }
				st.advance(now);
			}
			return { c, time: st.time };
		};
		const a = play(30), b = play(144);
		const steps = Math.min(a.time, b.time);
		expect(Math.abs(a.time - b.time)).toBeLessThanOrEqual(DT + 1e-9);
		const gap = Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z);
		report['30 against 144 pictures per second, metres apart'] = gap;
		expect(gap).toBeLessThanOrEqual(Math.max(a.c.v, b.c.v)*DT + 1e-6);
		expect(steps).toBeGreaterThan(11.9);
	});
});

describe('parked on a slope', () => {
	it('stays put for 60 s on an 11 % slope', () => {
		const w = straightWorld(400, { grade: .111 }), c = createCar(w, { s: 200 }), x = c.x, z = c.z;
		run(c, w, P, 60, {});
		expect(Math.hypot(c.x - x, c.z - z)).toBeLessThan(.001);
	});
	it('stays put for 60 s at the steepest point of Thousand Hills, metre 1012', async () => {
		const { thousandHills } = await import('../src/driving/world.js');
		const w = thousandHills(), c = createCar(w, { s: 1012 }), x = c.x, z = c.z;
		run(c, w, P, 60, {});
		expect(Math.hypot(c.x - x, c.z - z)).toBeLessThan(.001);
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nMeasured:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(3)).join(', ')}`).join('\n')); });
});
