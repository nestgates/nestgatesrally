// Balance on Thousand Hills: the barriers never beat driving, and drifting with nitro is the fastest way round
import { describe, it, expect } from 'vitest';
import { params } from './helpers.js';
import { thousandHills } from '../src/driving/world.js';
import { createBot } from '../src/driving/bot.js';
import { laps, bestNeverBrakes, bestDriftNitro, gripNitroBot } from './drivers.js';

const P = params(), W = thousandHills(), report = {};
const clean = laps(W, createBot(W, P), P);
const show = (r) => [r.best, r.hits.at(-1)];

describe('never braking does not pay', () => {
	it('the clean bot laps without touching a barrier', () => {
		report['clean bot: best lap s, hits in the last lap'] = show(clean);
		expect(clean.hits.every((h) => h === 0)).toBe(true);
	});
	for (const nitro of [false, true]) it(`a keyboard driver who never brakes${nitro ? ', nitro held whenever there is some,' : ''} is at least 1.5 s slower than the clean bot`, () => {
		const r = bestNeverBrakes(W, P, nitro);
		report[`never brakes${nitro ? ' with nitro' : ''}: best lap s, hits in the last lap`] = show(r);
		expect(r.best).toBeGreaterThanOrEqual(clean.best + 1.5);
	});
	it('a clumsy driver who touches the barriers a few times a lap loses a little, not a lot', () => {
		const r = laps(W, createBot(W, P, { grip: P.aLat*1.2 }), P);
		report['clumsy bot (plans with 1.2 times the grip): best lap s, hits in the last lap'] = show(r);
		expect(r.hits.at(-1)).toBeGreaterThan(0);
		expect(r.best - clean.best).toBeLessThan(3);
	});
});

describe('drifting with nitro', () => {
	it('is the fastest of all', () => {
		const dn = bestDriftNitro(W, P);
		const others = {
			clean, gripNitro: laps(W, gripNitroBot(W, P), P), clumsy: laps(W, createBot(W, P, { grip: P.aLat*1.2 }), P), wallRider: laps(W, createBot(W, P, { grip: P.aLat*1.6 }), P),
			neverBrakes: bestNeverBrakes(W, P, false), neverBrakesNitro: bestNeverBrakes(W, P, true),
		};
		report['drift and nitro bot: best lap s, hits in the last lap'] = show(dn);
		report['grip bot with nitro on straights: best lap s'] = others.gripNitro.best;
		report['bot planning with 1.6 times the grip, riding the barriers: best lap s, hits'] = show(others.wallRider);
		for (const r of Object.values(others)) expect(dn.best).toBeLessThan(r.best);
	});
});

describe('report', () => {
	it('prints the lap times', () => { console.log('\nBalance:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(2)).join(', ')}`).join('\n')); });
});
