// Barriers forgive: speed kept = max(0.25, cos α·(1 − 0.25·sin α))
import { describe, it, expect } from 'vitest';
import { DT, KMH, DEG, params, straightWorld, testWorld, run, createCar } from './helpers.js';
import { createBot } from '../src/driving/bot.js';
import { wrapAngle } from '../src/driving/trackModel.js';

const P = params();
const report = {};
const expected = (a) => Math.max(.25, Math.cos(a)*(1 - .25*Math.sin(a)));

// a car heading outward to the right at angle deg, at kmh
function hitAt(deg, kmh, input = { analog: true, throttle: 0 }) {
	const w = straightWorld(2000), c = createCar(w, { s: 100, d: 6, v: kmh*KMH });
	c.thN = c.thM = deg*DEG;
	let before = null, hit = null;
	run(c, w, P, 2, input, (car) => { const e = car.events.find((q) => q.type === 'hit'); if (e && !hit) hit = { ...e, v: car.v, thM: car.thM }; if (!hit) before = car.v; car.events.length = 0; if (hit) return false; });
	return { c, w, before, hit };
}

describe('impacts', () => {
	for (const [deg, kmh] of [[10, 150], [30, 150], [60, 100], [90, 60]]) it(`at ${deg}° and ${kmh} km/h the speed kept follows the formula`, () => {
		const { before, hit } = hitAt(deg, kmh);
		expect(hit).not.toBeNull();
		report[`${deg}° at ${kmh} km/h: speed kept, formula`] = [hit.v/before, expected(deg*DEG)];
		expect(hit.v/before).toBeCloseTo(expected(deg*DEG), 2);
	});
	it('a glancing 10° hit loses about 6 %', () => {
		const { before, hit } = hitAt(10, 150);
		expect(1 - hit.v/before).toBeGreaterThan(.04); expect(1 - hit.v/before).toBeLessThan(.08);
	});
	it('a head on hit keeps a quarter of the speed and points the car back along the road', () => {
		const { before, hit } = hitAt(90, 60);
		expect(hit.v/before).toBeCloseTo(.25, 2);
		expect(Math.abs(wrapAngle(hit.thM))/DEG).toBeLessThan(10);
		expect(wrapAngle(hit.thM)).toBeLessThan(0); // turned back towards the road (left of the road heading)
	});
	it('no sticking: after a head on hit, throttle alone takes the car off the barrier', () => {
		const { c, w } = hitAt(90, 60, { analog: true, throttle: 1 });
		run(c, w, P, 1.5, { analog: true, throttle: 1 });
		expect(Math.abs(c.d)).toBeLessThan(7);
		expect(c.v/KMH).toBeGreaterThan(30);
	});
	it('no passing through at 280 km/h', () => {
		const w = straightWorld(4000), c = createCar(w, { s: 100, d: 0, v: 280*KMH });
		c.thN = c.thM = 25*DEG;
		let worst = 0;
		run(c, w, P, 2, { analog: true, throttle: 1 }, (car) => { worst = Math.max(worst, Math.abs(car.d)); });
		expect(worst).toBeLessThanOrEqual(8);
		expect(Number.isFinite(c.x + c.z + c.v)).toBe(true);
	});
	it('scraping along a barrier while steering into it costs speed but never stops the car', () => {
		const w = straightWorld(4000), c = createCar(w, { s: 100, d: 7.5, v: 150*KMH });
		c.thN = c.thM = 3*DEG;
		run(c, w, P, 2, { analog: true, throttle: 1, steer: .3 });
		report['2 s scraping at 150 km/h, steering into the wall: km/h left'] = c.v/KMH;
		expect(c.v/KMH).toBeGreaterThan(100);
	});
});

// a right hand bend of radius r: its outer barrier is on the left (d below 0), the inner one on the right
const bendWorld = (r, angle = 120) => testWorld([{ len: 60 }, { r, angle }, { len: 300 }]);
// at kmh into the bend, pressed against one barrier with throttle and nitro held
function pressed(r, kmh, side, seconds = 1.5, into = 0) {
	const w = bendWorld(r), c = createCar(w, { s: 70, d: side*7.9, v: kmh*KMH, bar: 1 });
	c.thN = c.thM = w.road.heading(70) + side*into*DEG;
	let worstDecel = 0, slowing = 0, last = c.v, engineDuringSlow = -1e9;
	run(c, w, P, seconds, { analog: true, throttle: 1, nitro: true, steer: side > 0 ? 1 : 0 }, (car) => {
		const impact = car.events.some((e) => e.type === 'hit'); car.events.length = 0;
		if (!impact) worstDecel = Math.max(worstDecel, (last - car.v)/DT);
		if (car.wallSlowing) { slowing += DT; engineDuringSlow = Math.max(engineDuringSlow, car.accel); }
		last = car.v;
	});
	return { c, w, worstDecel, slowing, engineDuringSlow };
}

describe('the outer barrier of a bend never carries the car faster than the bend can be driven', () => {
	it('pressed against the outer barrier of a 40 m bend at 150 km/h with nitro held: slowed to half the bend grip limit, like heavy scraping', () => {
		const { c, worstDecel, slowing, engineDuringSlow } = pressed(40, 150, -1);
		const limit = P.wallGrip*Math.sqrt(P.aLat/(1/40));
		report['outer barrier, 40 m bend from 150 km/h: speed after 1.5 s km/h, limit km/h, worst slowdown m/s²'] = [c.v/KMH, limit/KMH, worstDecel];
		expect(slowing).toBeGreaterThan(.2);
		expect(engineDuringSlow).toBeLessThan(0); // no engine or nitro push while it slows
		expect(c.v).toBeLessThan(limit*1.15);
		expect(worstDecel).toBeLessThan(P.wallSlow + 5); // heavy scraping, not a sudden stop
	});
	it('touching it below the bend grip limit changes nothing', () => {
		const { slowing } = pressed(40, 60, -1, .6);
		expect(slowing).toBe(0);
	});
	it('the inner barrier stays as forgiving as on a straight', () => {
		const { slowing, c } = pressed(40, 150, 1, .6, 10); // aimed 10° into the inner barrier
		expect(c.hits).toBe(1);
		expect(slowing).toBe(0);
		expect(c.v/KMH).toBeGreaterThan(.85*150);
	});
	it('a light brush costs almost nothing, on a straight and in a fast bend', () => {
		for (const r of [0, 250]) {
			const w = r ? testWorld([{ len: 80 }, { r, angle: 70 }, { len: 200 }]) : straightWorld(800);
			const go = (brush) => {
				const c = createCar(w, { s: 70, d: -6.8, v: 200*KMH }), bot = createBot(w, P, { line: -6.8, speed: 200*KMH }); let touched = false;
				run(c, w, P, 3, (car, t) => {
					if (brush && Math.abs(t - .25) < DT/2) { const [x, , z] = w.road.at(car.s, -7.95); Object.assign(car, { x, z, d: -7.95, thM: car.thM - 2*DEG, thN: car.thN - 2*DEG }); }
					return bot(car);
				}, (car) => { touched ||= car.contact; });
				return { v: c.v, touched };
			};
			const a = go(true), b = go(false), lost = (b.v - a.v)/KMH;
			report[`light brush at 200 km/h ${r ? `in a ${r} m bend` : 'on a straight'}: km/h lost`] = lost;
			expect(a.touched).toBe(true); expect(lost).toBeLessThan(1.5);
		}
	});
});

describe('the hit counter', () => {
	const intoWall = (seconds, steer) => {
		const w = straightWorld(3000), c = createCar(w, { s: 100, d: 6, v: 100*KMH });
		let contacts = 0, impacts = 0, was = false;
		run(c, w, P, seconds, (car, t) => ({ analog: false, throttle: 1, steer: steer(t) }), (car) => {
			impacts += car.events.filter((e) => e.type === 'hit').length; car.events.length = 0;
			if (car.contact && !was) contacts++; was = car.contact;
		});
		return { hits: c.hits, contacts, impacts };
	};
	it('steering pressed into a wall for 2 s counts as one hit, while sparks and sound can follow every contact', () => {
		const r = intoWall(2, () => 1);
		report['2 s steering into a wall: hits counted, separate contacts, impacts'] = [r.hits, r.contacts, r.impacts];
		expect(r.impacts).toBeGreaterThan(1);
		expect(r.hits).toBe(1);
	});
	it('two contacts more than 1 s apart count twice', () => {
		const r = intoWall(3.2, (t) => t < .5 || (t > 2.0 && t < 2.5) ? 1 : t < 1.4 ? -1 : 0);
		expect(r.contacts).toBeGreaterThanOrEqual(2);
		expect(r.hits).toBe(2);
	});
});

describe('report', () => {
	it('prints the measured values', () => { console.log('\nBarriers:\n' + Object.entries(report).map(([k, v]) => `  ${k}: ${[v].flat().map((q) => q.toFixed(3)).join(', ')}`).join('\n')); });
});
