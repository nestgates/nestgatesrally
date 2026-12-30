// Thousand Hills itself: the real tightest bend, a full lap, grass, water and surface fades
import { describe, it, expect } from 'vitest';
import { DT, KMH, params, straightWorld, run, createCar } from './helpers.js';
import { thousandHills, START_METRE } from '../src/driving/world.js';
import { createBot } from '../src/driving/bot.js';
import { makeSurfaces } from '../src/driving/surfaces.js';

const P = params();
const report = {};
const W = thousandHills();

// drive from metre 860 to 1010 at a fixed target speed; true when no barrier was touched
function bend940(kmh, drift) {
	const c = createCar(W, { s: 860, v: kmh*KMH });
	const bot = createBot(W, P, { speed: kmh*KMH, drift: drift ? (car, k) => car.s > 905 && car.s < 930 && Math.abs(k) > .01 : undefined });
	let touched = false, drifted = 0, wide = 0;
	run(c, W, P, 15, bot, (car) => { touched ||= car.contact; if (car.s > 900 && car.s < 980) wide = Math.max(wide, Math.abs(car.d)); if (car.drifting) drifted += DT; if (car.s > 1010) return false; });
	return { clean: !touched && c.s > 1000, drifted, wide };
}
const fastest = (drift) => { let best = 0, wide = 0; for (let k = 40; k <= 200; k += 5) { const q = bend940(k, drift); if (q.clean) { best = k; wide = q.wide; } } return { best, wide }; };

describe('the real tightest bend, metre 940, on dirt', () => {
	it('can be driven by grip, and the speed is reported', () => {
		const { best, wide } = fastest(false);
		report['metre 940 by grip: fastest clean held km/h, widest metres off centre'] = [best, wide];
		expect(best).toBeGreaterThanOrEqual(60);
	});
	it('can be driven by drift, and the speed is reported', () => {
		const { best, wide } = fastest(true);
		report['metre 940 by drift: fastest clean held km/h, widest metres off centre'] = [best, wide];
		expect(best).toBeGreaterThanOrEqual(60);
		expect(bend940(best, true).drifted).toBeGreaterThan(.5);
	});
});

describe('a full lap', () => {
	it('the bot laps from a standing start at metre 90 without getting stuck', () => {
		const c = createCar(W, { s: START_METRE }), bot = createBot(W, P);
		let dist = 0, last = c.s, t = 0, slowest = 1e9;
		run(c, W, P, 120, bot, (car) => {
			let ds = car.s - last; if (ds < -W.road.length/2) ds += W.road.length; if (ds > W.road.length/2) ds -= W.road.length;
			dist += ds; last = car.s; t += DT; if (t > 5) slowest = Math.min(slowest, car.v);
			if (dist >= W.road.length) return false;
		});
		report['bot lap from standing, s; barrier hits; slowest km/h after the start'] = [t, c.hits, slowest/KMH];
		expect(dist).toBeGreaterThanOrEqual(W.road.length);
		expect(t).toBeLessThan(60);
	});
	it('a flying bot lap, for the lap time estimate', () => {
		const c = createCar(W, { s: START_METRE }), bot = createBot(W, P);
		let dist = 0, last = c.s, t = 0, lap = null;
		run(c, W, P, 200, bot, (car) => {
			let ds = car.s - last; if (ds < -W.road.length/2) ds += W.road.length; dist += ds; last = car.s; t += DT;
			if (lap === null && dist >= W.road.length) lap = t;
			if (dist >= 2*W.road.length) return false;
		});
		report['bot flying lap, s (grip only, no nitro, cautious)'] = t - lap;
		expect(t - lap).toBeLessThan(55);
	});
});

describe('surfaces', () => {
	it('grass slows a lot but never traps', () => {
		const w = straightWorld(3000), c = createCar(w, { s: 10, d: 7.9 });
		let t5 = null, t = 0;
		run(c, w, P, 30, { analog: true, throttle: 1 }, (car) => { t += DT; if (t5 === null && car.v > 40*KMH) t5 = t; });
		report['grass: seconds to 40 km/h from standing, top km/h'] = [t5, c.v/KMH];
		expect(t5).toBeLessThan(5);
		expect(c.v/KMH).toBeGreaterThan(70); expect(c.v/KMH).toBeLessThan(110);
	});
	it('water slows the car a little', () => {
		const w = straightWorld(9000, { water: { x: 4500, z: 0, width: 9000, length: 40, y: 1 } }), c = run(createCar(w, { s: 10 }), w, P, 60, { throttle: 1 });
		report['water: top km/h'] = c.v/KMH;
		expect(c.v/KMH).toBeGreaterThan(195); expect(c.v/KMH).toBeLessThan(220);
	});
	it('the lake on Thousand Hills is wet only where the road dips, metres 1096 to 1184', () => {
		const wet = [];
		for (let s = 900; s < 1300; s += 2) { const [x, , z] = W.road.at(s); if (W.surf.sample(s, 0, x, z).wet) wet.push(s); }
		expect(wet[0]).toBeGreaterThan(1085); expect(wet.at(-1)).toBeLessThan(1195);
	});
	it('asphalt fades into dirt over about 8 m at metre 630', () => {
		const g = (s) => { const [x, , z] = W.road.at(s); return W.surf.sample(s, 0, x, z).grip; };
		expect(g(620)).toBe(1); expect(g(640)).toBeCloseTo(.7, 6); expect(g(630)).toBeCloseTo(.85, 2);
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nThousand Hills:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(2)).join(', ')}`).join('\n')); });
});
