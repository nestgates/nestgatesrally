// Phase 7: pickups, missiles with a lock and a dodge, mines that shoot straight
import { describe, it, expect } from 'vitest';
import { DT, params, straightWorld } from './helpers.js';
import { createCar, stepCar } from '../src/driving/carModel.js';
import { createItems, ITEMS } from '../src/race/items.js';
import { thousandHills } from '../src/driving/world.js';
import { createBot } from '../src/driving/bot.js';
import { racingLine } from '../src/race/racingLine.js';
import { neverBrakesDriver } from './drivers.js';

const P = params({ assist: 1 }), ST = straightWorld(9000, { barrier: 14, roadHalf: 12 }), W = thousandHills(), line = racingLine(W.road, P);
const human = (w, number, s, d, v) => ({ c: createCar(w, { s, d, v }), player: true, human: true, finish: null, number });
const ahead = { throttle: 1, steer: 0 };

// two cars, past the first quiet seconds; events are kept with the time of the target
function pair(w, { v = 45, gap = 70, s = 500, d = 0, dA = 0 } = {}) {
	const a = human(w, 1, s, dA, v), b = human(w, 2, s + gap, d, v), log = [];
	const items = createItems(w, [a, b], (type, car, more) => log.push({ type, car, t: b.c.t, ...more }), { P });
	items.t = 10;
	const step = (ia = ahead, ib = ahead) => { ia = items.control(a, ia, DT, false); ib = items.control(b, ib, DT, false); stepCar(a.c, ia, DT, P, w); stepCar(b.c, ib, DT, P, w); items.step(DT); };
	return { a, b, items, log, step, has: (type) => log.some((e) => e.type === type) };
}
// a fires as soon as it has a lock. move(since, c): what b presses, since = seconds after the dodge moment began (negative before)
function shot(w, { move, driveA, driveB, ...o } = {}) {
	const q = pair(w, o); let end = null;
	for (let i = 0; i < 12/DT && !end; i++) {
		const m = q.items.missiles[0], since = m ? ITEMS.dodgeOpen - m.tti : -9, ib = { ...(driveB?.(q.b.c) ?? ahead) }, mv = move?.(since, q.b.c);
		q.step({ ...(driveA?.(q.a.c) ?? ahead), missile: q.a.locked && !m }, mv ? { ...ib, ...mv, analog: false } : ib);
		end = q.log.find((e) => ['missileHit', 'missileDodged', 'missileGone'].includes(e.type))?.type ?? null;
	}
	return end;
}

describe('missiles', () => {
	it('need a lock: a car ahead, in front of the nose, for half a second. Without one nothing fires and the missile is kept', () => {
		const q = pair(ST);
		q.step({ ...ahead, missile: true }); expect(q.has('noLock')).toBe(true); expect(q.a.missiles).toBe(1); expect(q.items.missiles).toHaveLength(0);
		for (let i = 0; i < .6/DT; i++) q.step();
		expect(q.a.locked).toBe(true); expect(q.a.lock).toBe(q.b); expect(q.b.lock).toBe(null); // nobody locks on a car behind
		q.step({ ...ahead, missile: true }); expect(q.a.missiles).toBe(0); expect(q.items.missiles).toHaveLength(1);
		for (let i = 0; i < .1/DT; i++) q.step({ ...ahead, missile: true });
		expect(q.items.missiles).toHaveLength(1); // one press, one missile
		const far = pair(ST, { gap: 200 }); for (let i = 0; i < 1/DT; i++) far.step(); expect(far.a.locked).toBe(false);
	});
	it('track the locked car when it changes lane early, and hit it', () => {
		for (const v of [30, 45, 60]) {
			expect(shot(ST, { v })).toBe('missileHit');
			for (const early of [1.6, 1.2, .8]) expect(shot(ST, { v, move: (t) => t > -early && t < -early + .4 ? { steer: 1 } : null }), `${v} m/s, turned ${early} s too early`).toBe('missileHit');
		}
	});
	for (const [name, keys] of [['turning', { steer: 1 }], ['drifting', { steer: 1, slide: true }]]) it(`are dodged by ${name} within 0.3 s of the warning, at any speed; 0.75 s is too late for a turn`, () => {
		for (const v of [30, 45, 60]) {
			for (const react of [.05, .2, .3]) expect(shot(ST, { v, move: (t) => t >= react ? keys : null }), `${v} m/s after ${react} s`).toBe('missileDodged');
			if (name === 'turning') expect(shot(ST, { v, move: (t) => t >= .75 ? keys : null })).toBe('missileHit');
		}
	});
	it('on the circuit: a clean car that does nothing is hit at least 80 percent of the time, a rough one (it saws at the wheel) 65; a drift on the warning, or a swerve against the bend, escapes at least 85 percent', () => {
		const clean = () => createBot(W, P, { path: line }), rough = () => neverBrakesDriver(W, P, { base: 6, lookK: .5, th: .6, corner: true });
		const share = (make, move) => { let hit = 0, n = 0; for (const gap of [30, 60, 100]) for (let s = 0; s < 1750; s += 45) { n++; if (shot(W, { s, gap, v: 38, d: make === clean ? line.offset(s + gap) : 0, move, driveA: clean(), driveB: make() }) === 'missileHit') hit++; } return hit/n; };
		const passive = [share(clean), share(rough)], drift = share(rough, (t, c) => t >= .25 ? { steer: c.d > 0 ? -1 : 1, throttle: 1, slide: true } : null);
		const swerve = (() => { let side = 0; return share(rough, (t, c) => { if (t < 0) side = 0; if (t < .25) return null; side ||= -Math.sign(c.pathRate) || 1; return { steer: side, throttle: 1 }; }); })();
		console.log(`missiles on the circuit, share that hit: clean bot ${passive[0].toFixed(2)}, rough driver ${passive[1].toFixed(2)}, drifting on the warning ${drift.toFixed(2)}, swerving against the bend ${swerve.toFixed(2)}`);
		expect(passive[0]).toBeGreaterThan(.8); expect(passive[1]).toBeGreaterThan(.65);
		expect(drift).toBeLessThan(.1); expect(swerve).toBeLessThan(.15);
	});
	it('leave time to dodge even when fired from close behind: at least 1.2 s in the air, and a drift on the warning escapes', () => {
		for (const gap of [10, 20, 40]) {
			const q = pair(ST, { gap }); let fired = null, hit = null;
			for (let i = 0; i < 8/DT && hit === null; i++) { q.step({ ...ahead, missile: q.a.locked && fired === null }); if (q.items.missiles.length && fired === null) fired = q.b.c.t; if (q.has('missileHit')) hit = q.b.c.t; }
			expect(hit - fired, `${gap} m`).toBeGreaterThan(1.2); expect(hit - fired).toBeLessThan(2.2);
			expect(shot(ST, { gap, move: (t) => t >= .25 ? { steer: 1, slide: true } : null }), `${gap} m`).toBe('missileDodged');
		}
	});
	it('a hit costs 1 to 3 s, keeps the car pointing where it was, and protects it from the next hit for 3 s', () => {
		const time = (hit) => { const q = pair(ST, { gap: 40 }); q.b.c.v = q.a.c.v = 55; if (!hit) q.a.missiles = 0; let t = 0; const th = q.b.c.thN; while (q.b.c.s < 1500 && t < 40) { q.step({ ...ahead, missile: q.a.locked }); t += DT; } expect(q.has('missileHit')).toBe(hit); expect(Math.abs(q.b.c.thN - th)).toBeLessThan(.02); return t; };
		const cost = time(true) - time(false); console.log(`a missile hit costs ${cost.toFixed(2)} s`);
		expect(cost).toBeGreaterThan(1); expect(cost).toBeLessThan(3);
		const q = pair(ST); for (let i = 0; i < .6/DT; i++) q.step(); q.a.missiles = 2; q.b.shieldT = 1e3;
		for (let i = 0; i < 4/DT && !q.has('shielded'); i++) q.step({ ...ahead, missile: i % 2 === 0 });
		expect(q.has('shielded')).toBe(true); expect(q.has('missileHit')).toBe(false); expect(q.b.struck).toBe(0);
	});
});

describe('mines', () => {
	it('shoot straight with no lock, then lie in the way: the owner drives past unharmed, the next car is hit', () => {
		const q = pair(ST, { gap: 15, d: 0 }); [q.a, q.b] = [q.b, q.a]; // now b follows a
		const [lead, tail] = [q.a, q.b]; lead.mines = 1;
		const step = (il, it2 = ahead) => { il = q.items.control(lead, il, DT, false); const i2 = q.items.control(tail, it2, DT, false); stepCar(lead.c, il, DT, P, ST); stepCar(tail.c, i2, DT, P, ST); q.items.step(DT); };
		step({ ...ahead, mine: true }); expect(q.items.mines).toHaveLength(1);
		const d0 = lead.c.d; for (let i = 0; i < 1/DT; i++) step(ahead);
		const m = q.items.mines[0]; expect(m.flying).toBe(false); expect(Math.abs(m.d - d0)).toBeLessThan(.5); expect(m.s).toBeGreaterThan(lead.c.s);
		for (let i = 0; i < 5/DT && !q.has('mineHit'); i++) step(ahead);
		const e = q.log.find((x) => x.type === 'mineHit'); expect(e.car).toBe(tail); expect(lead.struck).toBe(0); expect(e.direct).toBe(false);
	});
	it('hit a car straight ahead directly, and fly past one in another lane without following it', () => {
		const fire = (d) => { const q = pair(ST, { gap: 30, d }); q.a.mines = 1; q.step({ ...ahead, mine: true }); for (let i = 0; i < .9/DT; i++) q.step(); return q.log.find((e) => e.type === 'mineHit'); };
		expect(fire(0)?.direct).toBe(true); expect(fire(4)).toBeUndefined();
	});
	it('fired into a bend, stop at the barrier and stay on the road', () => {
		for (let s = 0; s < 1750; s += 60) { const q = pair(W, { s, gap: 300 }); q.a.mines = 1; q.step({ ...ahead, mine: true }); for (let i = 0; i < 1/DT; i++) q.step(); expect(Math.abs(q.items.mines[0].d)).toBeLessThanOrEqual(W.surf.barrier - 1.2 + 1e-9); expect(q.items.mines[0].flying).toBe(false); }
	});
});

describe('pickups', () => {
	it('give what they show, come back after 5 s, and are left alone by a car that is already full', () => {
		const q = pair(ST, { s: 190, gap: 1000, dA: -3 }); q.a.c.bar = 0; q.a.missiles = 0; // the second lane of the first row: nitro
		while (q.a.c.s < 230) q.step();
		expect(q.log.filter((e) => e.type === 'pickup').map((e) => e.kind)).toEqual(['nitro']); expect(q.a.c.bar).toBeCloseTo(ITEMS.nitro, 5);
		const b = q.items.boxes.find((x) => x.away > 0); expect(b.kind).toBe('nitro'); for (let i = 0; i < 5.1/DT; i++) q.step(); expect(b.away).toBeLessThanOrEqual(0);
		const full = pair(ST, { s: 190, gap: 1000, dA: -9 }); full.a.missiles = ITEMS.carry; while (full.a.c.s < 230) full.step(); expect(full.has('pickup')).toBe(false); expect(full.a.missiles).toBe(ITEMS.carry);
	});
});
