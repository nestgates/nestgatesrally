// Phase 7: the cars to choose from. The Hatch is the approved car, untouched; no other car is simply better
import { describe, it, expect } from 'vitest';
import { params } from './helpers.js';
import { thousandHills } from '../src/driving/world.js';
import { racingLine } from '../src/race/racingLine.js';
import { createBot } from '../src/driving/bot.js';
import { CARS, PARTS, MOST, carTuning, carById, carKeep } from '../src/driving/cars.js';
import { laps, neverBrakesDriver, bestDriftNitro } from './drivers.js';

const P0 = params(), W = thousandHills(), line = racingLine(W.road, P0), report = {};
const measure = (id, levels) => {
	const P = carTuning(P0, id, levels);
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
	it('a car with every part at the top is quicker, by less than 4 percent; no part is useless and none slows it down', () => {
		const full = Object.fromEntries(PARTS.map((p) => [p.id, MOST]));
		const all = measure('hatch', full); report['hatch with everything'] = all;
		for (const k of ['clean', 'drift', 'rough']) { expect(all[k], k).toBeLessThan(hatch[k] - .2); expect(all[k], k).toBeGreaterThan(hatch[k]*.96); }
		for (const id of ['engine', 'nitro', 'tyres']) { const r = measure('hatch', { [id]: MOST }); report[`hatch, ${id}`] = r; expect(Math.min(...['clean', 'drift', 'rough'].map((k) => r[k] - hatch[k])), id).toBeLessThan(-.05); }
		expect(carKeep('hatch', full)).toBeCloseTo(.15, 9); expect(carKeep('pickup', full)).toBeCloseTo(.35, 9);
		// nonsense from a broken save or a changed page changes nothing
		expect(carTuning(P0, 'hatch', { engine: 0, rocket: 5 })).toBe(P0); expect(carTuning(P0, 'hatch', { engine: 99 }).accel).toBeCloseTo(P0.accel*1.05, 9);
	});
	it('prints the lap times', () => { console.log('\nCars, best lap s (clean, drift and nitro, rough with A):\n' + Object.entries({ hatch, ...report }).map(([k, r]) => `  ${k}: ${r.clean.toFixed(2)}, ${r.drift.toFixed(2)}, ${r.rough.toFixed(2)}`).join('\n')); });
});
