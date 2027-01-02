// Phase 7: whole races with weapons on. Nobody gets stuck, and the difficulty still means what it says
import { describe, it, expect } from 'vitest';
import { DT, params } from './helpers.js';
import { thousandHills } from '../src/driving/world.js';
import { createRaceSim } from '../src/race/raceSim.js';
import { ITEMS } from '../src/race/items.js';
import { neverBrakesDriver } from './drivers.js';

const P = params({ assist: 1 }), W = thousandHills();
// the rough keyboard driver, who fires a missile when it has a lock, a mine now and then, and drifts 0.3 s after a warning
function race(difficulty, seed) {
	const base = neverBrakesDriver(W, P, { base: 6, lookK: .5, th: .6 }); let sim, cue = -9;
	const count = {}, atPlayer = [], worst = { stuck: 0, d: 0 };
	sim = createRaceSim(W, P, { difficulty, seed, weapons: true, playerDriver: (c) => {
		const i = base(c), p = sim.player, since = c.t - cue;
		i.missile = p.locked && c.t % 1 > .5; i.mine = p.mines > 0 && Math.abs(c.t % 4 - 2) < .02;
		if (since > .3 && since < .8) { i.slide = true; if (!i.steer) i.steer = c.d > 0 ? -1 : 1; }
		return i;
	} });
	while (!sim.done && sim.t < 420) {
		sim.step(DT);
		for (const e of sim.events) { count[e.type] = (count[e.type] ?? 0) + 1; if (e.type === 'dodgeNow' && e.car.player) cue = e.car.c.t; if (e.type === 'missileFire' && e.target.player) atPlayer.push(sim.raceT); }
		for (const car of sim.cars) { worst.d = Math.max(worst.d, Math.abs(car.c.d)); if (sim.state === 'racing' && car.finish === null) worst.stuck = Math.max(worst.stuck, car.stuckT); }
	}
	return { sim, count, atPlayer, worst };
}

describe('20 armed races per difficulty, with a rough keyboard driver', () => {
	for (const [difficulty, low, high] of [['easy', 12, 20], ['normal', 2, 14], ['hard', 0, 4]]) it(`${difficulty}: everyone finishes, nobody stuck, ${low} to ${high} wins`, () => {
		let wins = 0, fired = 0, hits = 0, mines = 0; const places = [];
		for (let seed = 1; seed <= 20; seed++) {
			const { sim, count, atPlayer, worst } = race(difficulty, seed);
			expect(sim.done).toBe(true); expect(worst.stuck).toBeLessThan(6); expect(worst.d).toBeLessThan(W.surf.barrier - .7);
			for (let i = 1; i < atPlayer.length; i++) expect(atPlayer[i] - atPlayer[i - 1]).toBeGreaterThanOrEqual(ITEMS.playerGrace - .02); // fair: never two at once at the player
			const place = sim.results().find((r) => r.player).place; places.push(place); if (place === 1) wins++;
			fired += count.missileFire ?? 0; hits += count.missileHit ?? 0; mines += count.mineHit ?? 0;
		}
		console.log(`${difficulty}: ${wins} wins, places ${places.join(' ')}; a race has ${(fired/20).toFixed(1)} missiles, ${(hits/20).toFixed(1)} missile hits, ${(mines/20).toFixed(1)} mine hits`);
		expect(wins).toBeGreaterThanOrEqual(low); expect(wins).toBeLessThanOrEqual(high);
		expect(fired/20).toBeGreaterThan(3);
	});
	it('the same seed gives the same race', () => { const a = race('normal', 5).sim.results(), b = race('normal', 5).sim.results(); expect(a).toEqual(b); });
	it('without weapons nothing of this exists', () => { const sim = createRaceSim(W, P, {}); expect(sim.items).toBe(null); expect(sim.player.missiles).toBeUndefined(); });
});
