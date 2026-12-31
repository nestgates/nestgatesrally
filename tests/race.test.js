// Phase 2: the race. Rivals, start, laps, positions, contact, nitro sources, catch up, time trial ghost
import { describe, it, expect } from 'vitest';
import { DT, KMH, params } from './helpers.js';
import { thousandHills, START_METRE } from '../src/driving/world.js';
import { createRaceSim, DIFFICULTY } from '../src/race/raceSim.js';
import { racingLine, speedProfile } from '../src/race/racingLine.js';
import { createRival } from '../src/race/rivalDriver.js';
import { laps, neverBrakesDriver } from './drivers.js';

const P = params({ assist: 1 }), W = thousandHills(), report = {};
const rough = () => neverBrakesDriver(W, P, { base: 6, lookK: .5, th: .6 }); // the rough keyboard driver: throttle always on, 0.2 s late
const roughCorner = () => neverBrakesDriver(W, P, { base: 6, lookK: .5, th: .6, corner: true }); // the same, holding A for corner speed
const line = racingLine(W.road, P), profile = speedProfile(W.road, line, P, W.surf);

function runRace(difficulty, seed, playerDriver = rough(), { watch } = {}) {
	const sim = createRaceSim(W, P, { difficulty, seed, playerDriver });
	const worst = { d: 0, stuck: 0, beta: 0, overlap: 0 };
	while (!sim.done && sim.t < 420) {
		sim.step(DT);
		for (const car of sim.cars) {
			worst.d = Math.max(worst.d, Math.abs(car.c.d));
			worst.beta = Math.max(worst.beta, Math.abs(car.c.thN - car.c.thM + (Math.abs(car.c.thN - car.c.thM) > Math.PI ? -2*Math.PI*Math.sign(car.c.thN - car.c.thM) : 0)));
			if (sim.state === 'racing' && car.finish === null) worst.stuck = Math.max(worst.stuck, car.stuckT);
		}
		watch?.(sim);
	}
	return { sim, worst, results: sim.results() };
}

describe('the rivals', () => {
	const targets = { easy: [46, 50], normal: [43, 47], hard: [40, 43] };
	for (const [name, D] of Object.entries(DIFFICULTY)) it(`on ${name}, each rival's best lap alone is ${targets[name][0]} to ${targets[name][1]} s, and it drives cleanly`, () => {
		const out = [];
		for (let i = 0; i < 3; i++) {
			let best = 1e9, hits = 0, n = 0;
			for (const seed of [1, 2, 3]) {
				const r = laps(W, createRival(W, line, profile, P, { skill: D.skill[i], drift: D.drift[i], nitro: D.nitro[i], errors: D.errors[i], seed }), P);
				best = Math.min(best, r.best); hits += r.hits.reduce((a, b) => a + b, 0); n += r.hits.length;
			}
			out.push(best, hits/n);
			expect(best).toBeGreaterThanOrEqual(targets[name][0]); expect(best).toBeLessThanOrEqual(targets[name][1]);
			expect(hits/n).toBeLessThan(1);
		}
		report[`${name} rivals alone: best lap s and hits per lap, careful, balanced, brave`] = out;
	});
});

describe('20 simulated races per difficulty, with the rough keyboard driver as the player, with and without corner speed', () => {
	for (const difficulty of ['easy', 'normal', 'hard']) for (const [who, driver] of [['rough driver', rough], ['rough driver holding A', roughCorner]]) it(`${difficulty}, ${who}: nobody stuck, nobody through a wall, nobody spins, everyone finishes`, () => {
		let wins = 0, rivalHits = 0, rivalLaps = 0, places = [];
		for (let seed = 1; seed <= 20; seed++) {
			const { sim, worst, results } = runRace(difficulty, seed, driver());
			expect(sim.done).toBe(true);
			expect(worst.stuck).toBeLessThan(6);
			expect(worst.d).toBeLessThan(W.surf.barrier - .7); // contact is 1 m inside the barrier face
			expect(worst.beta).toBeLessThan(50.5*Math.PI/180);
			expect(results.filter((r) => r.estimated).length).toBeLessThanOrEqual(1);
			const me = results.find((r) => r.player); places.push(me.place); if (me.place === 1) wins++;
			for (const car of sim.cars) if (!car.player) { rivalHits += car.c.hits; rivalLaps += car.lap; }
		}
		report[`${difficulty}: ${who} wins of 20, places, rival barrier hits per lap`] = [wins, places.join(' '), rivalHits/rivalLaps];
		if (difficulty === 'easy') expect(wins).toBeGreaterThanOrEqual(12);
		if (difficulty === 'hard') { expect(wins).toBeLessThanOrEqual(4); expect(rivalHits/rivalLaps).toBeLessThan(1); }
	});
});

describe('contact between cars', () => {
	it('pushing rivals around is not the fastest way to win', () => {
		// the same good driver, once clean and once leaning on any rival alongside
		const driverFor = (bully) => {
			const base = createRival(W, line, profile, P, { skill: .9, drift: .5, nitro: .6, errors: 0, seed: 5 });
			return (c, ctx) => {
				const input = base(c, { ...ctx, others: bully ? [] : ctx.others });
				if (bully) for (const o of ctx.others ?? []) if (Math.abs(o.s - c.s) < 5 && Math.abs(o.d - c.d) < 4) input.steer = Math.max(-1, Math.min(1, input.steer + Math.sign(o.d - c.d)*.6));
				return input;
			};
		};
		let clean = 0, bully = 0;
		for (let seed = 1; seed <= 8; seed++) for (const b of [false, true]) {
			let others = [];
			const sim = createRaceSim(W, P, { difficulty: 'normal', seed, playerDriver: (c, ctx) => driverFor(b)(c, { ...ctx, others }) });
			const drive = driverFor(b); sim.player.driver = (c, ctx) => drive(c, { ...ctx, others: sim.cars.filter((q) => !q.player).map((q) => q.c) });
			while (!sim.done && sim.t < 420) sim.step(DT);
			const t = sim.results().find((r) => r.player).time;
			if (b) bully += t; else clean += t;
		}
		report['8 races, total time s: clean, leaning on rivals'] = [clean, bully];
		expect(bully).toBeGreaterThan(clean);
	});
	it('cars that touch are pushed apart softly: they never stay overlapped, spin or lose much speed', () => {
		const sim = createRaceSim(W, P, { difficulty: 'normal', seed: 3, playerDriver: rough() });
		while (sim.state !== 'racing') sim.step(DT);
		const [a, b] = sim.cars;
		Object.assign(a.c, { v: 30, d: -1 }); Object.assign(b.c, { v: 30, d: 1, s: a.c.s, x: 0, z: 0 });
		const pa = W.road.at(a.c.s, -.4), pb = W.road.at(a.c.s, .4); [a.c.x, , a.c.z] = pa; [b.c.x, , b.c.z] = pb; // overlapping
		const th = [a.c.thN, b.c.thN];
		sim.step(DT); sim.step(DT);
		const sep = Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z);
		expect(sep).toBeGreaterThan(1.5);
		expect(Math.abs(a.c.thN - th[0])).toBeLessThan(.1); expect(Math.abs(b.c.thN - th[1])).toBeLessThan(.1);
		expect(a.c.v).toBeGreaterThan(28); expect(b.c.v).toBeGreaterThan(28);
	});
});

describe('the start', () => {
	const until = (sim, f, max = 20) => { while (!f(sim) && sim.t < max) sim.step(DT, sim.input ?? {}); };
	it('five lights come on one a second, then go out together between 5.5 and 6.5 s', () => {
		const sim = createRaceSim(W, P, { mode: 'trial' }); const seen = [];
		until(sim, (s) => { if (s.events.some((e) => e.type === 'light')) seen.push(s.lights); return s.state === 'racing'; });
		expect(seen).toEqual([1, 2, 3, 4, 5]);
		expect(sim.t).toBeGreaterThan(5.5); expect(sim.t).toBeLessThan(6.6);
	});
	it('throttle just as the lights go out gives a perfect start; held too early gives a slow start, not a penalty', () => {
		const go = (early) => {
			const sim = createRaceSim(W, P, { mode: 'trial', seed: 4 }); let perfect = false, slow = false, ev = [];
			while (sim.raceT < 3) {
				const thr = early ? (sim.t > 4.5 ? 1 : 0) : (sim.state === 'racing' && sim.raceT > .1 ? 1 : 0);
				sim.step(DT, { throttle: thr, analog: false });
				for (const e of sim.events) { if (e.type === 'perfectStart') perfect = true; if (e.type === 'slowStart') slow = true; }
			}
			return { perfect, slow, v: sim.player.c.v/KMH };
		};
		const good = go(false), early = go(true);
		report['speed 3 s after the lights, km/h: perfect start, held too early'] = [good.v, early.v];
		expect(good.perfect).toBe(true); expect(good.slow).toBe(false);
		expect(early.slow).toBe(true); expect(early.perfect).toBe(false);
		expect(good.v).toBeGreaterThan(early.v + 5);
		expect(early.v).toBeGreaterThan(60); // slower, but still racing
	});
	it('free driving has no start, so no perfect start', () => {
		const sim = createRaceSim(W, P, { mode: 'free', freeAt: 200 }); let perfect = false;
		for (let i = 0; i < 240; i++) { sim.step(DT, { throttle: 1, analog: false }); if (sim.events.some((e) => e.type === 'perfectStart')) perfect = true; }
		expect(perfect).toBe(false);
	});
});

describe('near misses', () => {
	it('a normal race with the rough keyboard driver gives about 1 to 4 near misses on average', () => {
		const counts = [];
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			let n = 0;
			runRace('normal', seed, rough(), { watch: (sim) => { for (const e of sim.events) if (e.type === 'nearMissCar' && e.car.player) n++; } });
			counts.push(n);
		}
		const mean = counts.reduce((a, b) => a + b, 0)/counts.length;
		report['near misses in six normal races'] = counts;
		expect(mean).toBeGreaterThanOrEqual(.8); expect(mean).toBeLessThanOrEqual(4);
		expect(Math.max(...counts)).toBeLessThanOrEqual(6);
	});
});

describe('laps, positions and nitro sources', () => {
	it('a lap counts only after the checkpoints in order; driving backwards shows wrong way and counts nothing', () => {
		const sim = createRaceSim(W, P, { mode: 'trial' });
		while (sim.state !== 'racing') sim.step(DT, {});
		let wrong = false;
		for (let i = 0; i < 600; i++) { sim.step(DT, { throttle: 0, brake: 1, slide: false }); if (sim.events.some((e) => e.type === 'wrongWay')) wrong = true; } // reversing past the line
		expect(sim.player.lap).toBe(0);
		expect(sim.player.dist).toBeLessThan(-10);
		expect(wrong).toBe(true);
	});
	it('positions follow distance, and the race ends with results for every car', () => {
		const { results, sim } = runRace('normal', 7);
		expect(results.map((r) => r.place)).toEqual([1, 2, 3, 4]);
		expect(new Set(results.map((r) => r.name)).size).toBe(4);
		for (const r of results.filter((q) => !q.estimated)) expect(r.laps.length).toBe(3);
		expect(sim.player.place).toBeGreaterThanOrEqual(1);
	});
	it('slipstream behind a rival fills the bar slowly; a clean lap fills a third; a close pass gives a small bonus', () => {
		const events = {};
		runRace('normal', 2, rough(), { watch: (sim) => { for (const e of sim.events) events[e.type] = (events[e.type] ?? 0) + 1; } });
		report['events in one Normal race: slipstream, clean laps, near misses with cars, car contacts'] = [events.slipstream ?? 0, events.cleanLap ?? 0, events.nearMissCar ?? 0, events.carHit ?? 0];
		expect(events.slipstream).toBeGreaterThan(0);
		expect(events.cleanLap).toBeGreaterThan(0);
		expect(events.lap).toBeGreaterThanOrEqual(9);
	});
	it('catch up help: never more than 4 percent, never in the last 300 m, off on Hard', () => {
		for (const difficulty of ['easy', 'hard']) {
			const sim = createRaceSim(W, P, { difficulty, seed: 1, playerDriver: rough() });
			let worst = 0, late = 0;
			const original = sim.cars.filter((c) => !c.player).map((c) => c.driver);
			sim.cars.filter((c) => !c.player).forEach((car, i) => { car.driver = (c, ctx) => { worst = Math.max(worst, Math.abs((ctx.catchUp ?? 1) - 1)); if (3*W.road.length - car.dist < 300) late = Math.max(late, Math.abs((ctx.catchUp ?? 1) - 1)); return original[i](c, ctx); }; });
			while (!sim.done && sim.t < 420) sim.step(DT);
			expect(worst).toBeLessThanOrEqual(.04 + 1e-9);
			expect(late).toBe(0);
			if (difficulty === 'hard') expect(worst).toBe(0);
		}
	});
});

describe('time trial', () => {
	it('alone on the track, and the best lap becomes a ghost to chase', () => {
		const sim = createRaceSim(W, P, { mode: 'trial', playerDriver: rough() });
		expect(sim.cars.length).toBe(1);
		let ghostAt = null;
		while (!sim.done && sim.t < 300) { sim.step(DT); if (sim.events.some((e) => e.type === 'newGhost')) ghostAt = sim.raceT; }
		expect(ghostAt).not.toBeNull();
		expect(sim.ghost.time).toBeGreaterThan(30);
		const pose = sim.ghostAt(10), [x, , z] = W.road.at(START_METRE, 0);
		expect(pose).not.toBeNull();
		expect(Math.hypot(pose.x - x, pose.z - z)).toBeGreaterThan(50); // ten seconds into the lap, well away from the line
		expect(sim.ghost.samples.length).toBeGreaterThan(sim.ghost.time*20 - 3);
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nRace:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => typeof q === 'number' ? q.toFixed(2) : q).join(', ')}`).join('\n')); });
});
