// Balance on Thousand Hills: the barriers never beat driving, drifting with nitro is the fastest way round, and corner
// speed (A) helps a rough driver round cleanly without making a skilled one any quicker
import { describe, it, expect } from 'vitest';
import { params } from './helpers.js';
import { thousandHills } from '../src/driving/world.js';
import { createBot } from '../src/driving/bot.js';
import { racingLine } from '../src/race/racingLine.js';
import { laps, bestNeverBrakes, bestDriftNitro, neverBrakesDriver, bestCornerSpeed } from './drivers.js';

const P = params(), W = thousandHills(), line = racingLine(W.road, P), report = {};
const show = (r) => [r.best, r.hits.at(-1)];
const straightAhead = (c) => Math.abs(W.road.curvature(c.s + 30)) < .004 && Math.abs(W.road.curvature(c.s + 60)) < .004;
// clean driving on the racing line: the fastest lap of the line bot that never touches a barrier, over how much of
// the grip it plans with
const cleanRuns = [.85, .95, 1, 1.05, 1.1, 1.15, 1.2].map((g) => ({ g, ...laps(W, createBot(W, P, { path: line, grip: P.aLat*g }), P) }));
const clean = cleanRuns.filter((r) => r.hits.every((h) => h === 0)).sort((a, b) => a.best - b.best)[0];

describe('never braking does not pay', () => {
	it('clean driving on the racing line laps without touching a barrier', () => {
		report[`clean on the racing line (plans with ${clean.g} of the grip): best lap s, hits in the last lap`] = show(clean);
		expect(clean.hits.every((h) => h === 0)).toBe(true);
	});
	for (const nitro of [false, true]) it(`a keyboard driver who never brakes${nitro ? ', nitro held whenever there is some,' : ''} is at least 1.5 s slower than clean driving`, () => {
		const r = bestNeverBrakes(W, P, nitro, line);
		report[`never brakes${nitro ? ' with nitro' : ''}: best lap s, hits in the last lap`] = show(r);
		expect(r.best).toBeGreaterThanOrEqual(clean.best + 1.5);
	});
	it('a clumsy driver who touches the barriers a few times a lap loses a little, not a lot', () => {
		const r = laps(W, createBot(W, P, { path: line, grip: P.aLat*1.3 }), P);
		report['clumsy bot (plans with 1.3 times the grip): best lap s, hits in the last lap'] = show(r);
		expect(r.hits.at(-1)).toBeGreaterThan(0);
		expect(r.best - clean.best).toBeLessThan(3);
		expect(r.best).toBeGreaterThan(clean.best);
	});
});

describe('drifting with nitro', () => {
	it('is the fastest of all', () => {
		const dn = bestDriftNitro(W, P, line);
		const gripNitro = [1, 1.05, 1.1, 1.15].map((g) => laps(W, createBot(W, P, { path: line, grip: P.aLat*g, nitro: straightAhead }), P));
		const others = {
			clean, clumsy: laps(W, createBot(W, P, { path: line, grip: P.aLat*1.3 }), P), wallRider: laps(W, createBot(W, P, { path: line, grip: P.aLat*1.6 }), P),
			neverBrakes: bestNeverBrakes(W, P, false, line), neverBrakesNitro: bestNeverBrakes(W, P, true, line), cornerSpeed: bestCornerSpeed(W, P, line),
			...Object.fromEntries(gripNitro.map((r, i) => [`gripNitro${i}`, r])),
		};
		report['drift and nitro bot: best lap s, hits in the last lap'] = show(dn);
		report['grip bot with nitro on straights, best of four grips: best lap s'] = Math.min(...gripNitro.map((r) => r.best));
		report['bot planning with 1.6 times the grip, riding the barriers: best lap s, hits'] = show(others.wallRider);
		for (const r of Object.values(others)) expect(dn.best).toBeLessThan(r.best);
	});
});

describe('corner speed (A)', () => {
	it('takes a rough keyboard driver round with no barrier hits, in about 44 s', () => {
		const Pa = { ...P, assist: 1 }, r = laps(W, neverBrakesDriver(W, Pa, { base: 6, lookK: .5, th: .6, corner: true }), Pa);
		const without = laps(W, neverBrakesDriver(W, Pa, { base: 6, lookK: .5, th: .6 }), Pa);
		report['rough driver holding A: best lap s, hits in the last lap'] = show(r);
		report['the same rough driver without A: best lap s, hits in the last lap'] = show(without);
		expect(r.hits.every((h) => h === 0)).toBe(true);
		expect(r.best).toBeGreaterThan(42); expect(r.best).toBeLessThan(47);
	});
	it('a skilled driver without it is at least 2 s a lap faster than the best driver holding it', () => {
		const dn = bestDriftNitro(W, P, line), a = bestCornerSpeed(W, P, line);
		report['best driver holding A all the lap: best lap s'] = a.best;
		expect(a.best - dn.best).toBeGreaterThanOrEqual(2);
	});
});

describe('report', () => {
	it('prints the lap times', () => { console.log('\nBalance:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(2)).join(', ')}`).join('\n')); });
});
