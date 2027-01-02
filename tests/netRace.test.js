// Phase 8: whole online races between separate computers, each with its own race and its own clock, over links with delay,
// jitter and loss. Everybody must see the same race
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { params } from './helpers.js';
import { thousandHills } from '../src/driving/world.js';
import { createRaceSim, RIVALS } from '../src/race/raceSim.js';
import { createRival } from '../src/race/rivalDriver.js';
import { createOnline } from '../src/net/online.js';
import { fakeNet } from './net.js';

const P = params({ assist: 1 }), W = thousandHills();
beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] }));
afterEach(() => vi.useRealTimers());

// drive(i): what player i does on top of the driver: { missile, drift }
async function play({ net, count = 2, settings = {}, fps = 30, until = 200, watch = () => {}, quit = null }) {
	const comps = Array.from({ length: count }, (_, i) => {
		const q = { i, sim: null, events: [], closed: null, skew: i*1234.5 + (i ? 77 : 0) };
		q.now = () => performance.now()/1000 + q.skew; // every computer counts from its own start
		q.net = createOnline({ ...net, now: q.now, me: { id: `p${i}`, name: `Player ${i}`, car: 'hatch' }, rivals: RIVALS, on: { change() {}, closed: (w) => { q.closed = w; }, start(s) {
			const me = s.entrants.findIndex((e) => e.id === `p${i}`);
			q.sim = createRaceSim(W, P, { laps: s.settings.laps, difficulty: s.settings.difficulty, seed: s.race, weapons: s.settings.weapons, net: q.net.netFor(s) });
			const d = createRival(W, q.sim.line, q.sim.profile, P, { skill: .9 - i*.03, drift: .4, nitro: .5, errors: 0, seed: 5 + i });
			q.sim.player.driver = (c, ctx) => ({ ...d(c, ctx), missile: q.sim.player.locked && Math.floor(q.sim.t*2) % 2 === 0, mine: Math.floor(q.sim.t/9) % 2 === 1 }); q.me = me; q.net.attach(q.sim);
		} } });
		return q;
	});
	comps[0].net.open('host', 'HILLS', settings); for (const q of comps.slice(1)) q.net.open('guest', 'HILLS');
	await vi.advanceTimersByTimeAsync(5000); comps[0].net.startRace(); await vi.advanceTimersByTimeAsync(400);
	for (let t = 0; t < until && !comps.every((q) => q.sim?.done || q.out || q.closed); t += 1/fps) {
		await vi.advanceTimersByTimeAsync(1000/fps);
		for (const q of comps) {
			if (!q.sim || q.out || q.closed) continue;
			if (!q.net.early) for (let k = 0; k < 120/fps; k++) { q.sim.step(1/120, {}); q.events.push(...q.sim.events.map((e) => ({ type: e.type, car: e.car && q.sim.cars.indexOf(e.car), other: e.by && q.sim.cars.indexOf(e.by), t: q.sim.raceT }))); }
			q.net.tick();
		}
		if (quit && t > quit.at && !comps[quit.who].out) { comps[quit.who].out = true; if (quit.politely) comps[quit.who].net.leave(); else { comps[quit.who].net.tick = () => {}; net.cut(quit.who); } }
		watch(comps, t);
	}
	return comps;
}
const order = (q) => q.sim.results().map((r) => r.number);
const count = (q, type, car) => q.events.filter((e) => e.type === type && (car === undefined || e.car === car)).length;

describe('an online race', () => {
	it('two people and two rivals: the same race on both computers', async () => {
		const gaps = [], starts = [];
		const comps = await play({ net: fakeNet(), settings: { laps: 2, difficulty: 'easy' }, watch: ([a, b]) => {
			if (a.sim?.state === 'racing' && b.sim?.state === 'racing' && !starts.length) starts.push(a.sim.raceT - b.sim.raceT);
			if (a.sim?.raceT > 8 && !a.sim.done) for (let i = 0; i < 4; i++) { const p = a.sim.cars[i], q = b.sim.cars[i]; if (p.finish === null && q.finish === null) gaps.push(Math.hypot(p.c.x - q.c.x, p.c.z - q.c.z)); }
		} });
		const [a, b] = comps; expect(a.sim.done && b.sim.done).toBe(true);
		expect(Math.abs(starts[0])).toBeLessThan(.05); // the lights go out together
		gaps.sort((x, y) => x - y); const mid = gaps[gaps.length >> 1], high = gaps[Math.floor(gaps.length*.95)];
		console.log(`cars seen apart: half under ${mid.toFixed(2)} m, 95 in 100 under ${high.toFixed(2)} m, most ${gaps.at(-1).toFixed(1)} m`);
		expect(mid).toBeLessThan(.5); expect(high).toBeLessThan(3);
		expect(order(a)).toEqual(order(b)); expect(a.sim.results().map((r) => r.time)).toEqual(b.sim.results().map((r) => r.time));
		expect(a.sim.results().find((r) => r.player).number).not.toBe(b.sim.results().find((r) => r.player).number);
		// every hit is seen by both, on the same car
		for (let i = 0; i < 4; i++) for (const type of ['missileHit', 'mineHit']) expect(count(a, type, i), `${type} ${i}`).toBe(count(b, type, i));
		expect(count(a, 'missileFire')).toBe(count(b, 'missileFire')); expect(count(a, 'missileFire')).toBeGreaterThan(0);
	});
	it('four people, no rivals, through the server only, and a slow computer', async () => {
		const net = fakeNet({ direct: () => false }); const comps = await play({ net, count: 4, fps: 20, settings: { laps: 1, ai: false } });
		for (const q of comps) { expect(q.sim.done).toBe(true); expect(order(q)).toEqual(order(comps[0])); }
		const perSecond = net.stats.room/comps[0].sim.raceT; console.log(`messages sent to the room each second: ${perSecond.toFixed(1)}`);
		expect(perSecond*4).toBeLessThan(100); // the free server passes on a hundred each second, each one counted once for every person in the room
	});
	it('a player who leaves is out, and the race goes on', async () => {
		const comps = await play({ net: fakeNet(), count: 3, settings: { laps: 1, ai: false }, quit: { who: 2, at: 20, politely: true } });
		for (const q of comps.slice(0, 2)) { expect(q.sim.done).toBe(true); expect(q.sim.results().at(-1)).toMatchObject({ time: null }); expect(count(q, 'gone')).toBe(1); }
	});
	it('a player whose computer dies is out after a few seconds', async () => {
		const net = fakeNet(); net.cut = (i) => { net.dead = `p${i}`; }; const make = net.makeLinks;
		net.makeLinks = (o) => { const l = make(o), send = l.send; l.send = (...a) => { if (net.dead !== o.me) send(...a); }; return l; };
		const comps = await play({ net, settings: { laps: 1, ai: false }, quit: { who: 1, at: 20 } });
		expect(comps[0].sim.done).toBe(true); expect(comps[0].sim.results()[0].player).toBe(true);
	});
	it('the race closes when the host leaves', async () => {
		const comps = await play({ net: fakeNet(), settings: { laps: 1 }, quit: { who: 0, at: 15, politely: true }, until: 60 });
		expect(comps[1].closed).toBe('hostLeft');
	});
});
