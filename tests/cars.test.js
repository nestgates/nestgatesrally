// Phase 7: the cars to choose from. The Hatch is the approved car, untouched; no other car is simply better
import { describe, it, expect } from 'vitest';
import { params } from './helpers.js';
import { thousandHills } from '../src/driving/world.js';
import { racingLine } from '../src/race/racingLine.js';
import { createBot } from '../src/driving/bot.js';
import { CARS, carTuning, carById } from '../src/driving/cars.js';
import { laps, neverBrakesDriver, bestDriftNitro } from './drivers.js';

const P0 = params(), W = thousandHills(), line = racingLine(W.road, P0), report = {};
const measure = (id) => {
	const P = carTuning(P0, id);
	const clean = [.95, 1, 1.05, 1.1, 1.15].map((g) => laps(W, createBot(W, P, { path: line, grip: P.aLat*g }), P)).filter((r) => r.hits.every((h) => !h)).sort((a, b) => a.best - b.best)[0];
	return { clean: clean.best, drift: bestDriftNitro(W, P, line).best, rough: laps(W, neverBrakesDriver(W, P, { base: 6, lookK: .5, th: .6, corner: true }), P).best };
};
const hatch = measure('hatch');

describe('the cars', () => {
	it('the Hatch is the approved car: the very same numbers', () => { expect(carTuning(P0, 'hatch')).toBe(P0); expect(carById('nothing')).toBe(CARS[0]); });
	it('a changed slider reaches every car', () => {
		const P = params(), q = carTuning(P, 'muscle'), was = q.accel; P.accel *= 2; P.kBeta = 9;
		expect(q.accel).toBeCloseTo(was*2, 9); expect(q.kBeta).toBe(9);
	});
	for (const { id } of CARS.slice(1)) it(`${id}: clean, drifting with nitro and roughly driven, its best lap is within 0.6 s of the Hatch`, () => {
		const r = measure(id); report[id] = r;
		for (const k of ['clean', 'drift', 'rough']) expect(Math.abs(r[k] - hatch[k]), k).toBeLessThan(.6);
	});
	it('prints the lap times', () => { console.log('\nCars, best lap s (clean, drift and nitro, rough with A):\n' + Object.entries({ hatch, ...report }).map(([k, r]) => `  ${k}: ${r.clean.toFixed(2)}, ${r.drift.toFixed(2)}, ${r.rough.toFixed(2)}`).join('\n')); });
});
