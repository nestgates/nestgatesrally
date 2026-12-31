// Drivers for the balance tests: the clean bot, a keyboard driver who never brakes, and a drift and nitro bot
import { createCar, stepCar } from '../src/driving/carModel.js';
import { createBot } from '../src/driving/bot.js';
import { wrapAngle } from '../src/driving/trackModel.js';
import { START_METRE } from '../src/driving/world.js';
import { DT } from './helpers.js';

const { abs, sin, atan2, max, min, hypot } = Math;

// three laps from a standing start at the start line; best is the fastest flying lap, hits counted per lap
export function laps(world, driver, P, n = 3) {
	const L = world.road.length, c = createCar(world, { s: START_METRE });
	let dist = 0, last = c.s, t = 0, hits0 = 0;
	const marks = [], hits = [];
	while (t < 120*n && marks.length < n) {
		stepCar(c, driver(c), DT, P, world); t += DT; c.events.length = 0;
		let ds = c.s - last; if (ds < -L/2) ds += L; if (ds > L/2) ds -= L; dist += ds; last = c.s;
		if (dist >= (marks.length + 1)*L) { marks.push(t); hits.push(c.hits - hits0); hits0 = c.hits; }
	}
	const times = marks.map((m, i) => m - (i ? marks[i - 1] : 0));
	return { times, best: times.length > 1 ? min(...times.slice(1)) : Infinity, hits };
}

// throttle always on; steering left, right or off, decided 0.2 s late. It aims at a point ahead on the middle line,
// or on the racing line when path is given. corner: A held all the time (corner speed)
export function neverBrakesDriver(world, P, { base = 6, lookK = .35, th = .3, delay = .2, nitro = false, path = null, corner = false } = {}) {
	const q = []; let cur = 0;
	return (c) => {
		const look = base + abs(c.v)*lookK, [tx, , tz] = world.road.at(c.s + look, path ? path.offset(c.s + look) : 0);
		const err = wrapAngle(atan2(tz - c.z, tx - c.x) - c.thM), dist = hypot(tx - c.x, tz - c.z);
		const kappa = 2*sin(err)/max(dist, 1), av = max(abs(c.v), 1);
		const want = kappa*av/min(av/P.rMin, P.aLat/av);
		q.push([c.t, want > th ? 1 : want < -th ? -1 : 0]);
		while (q.length && q[0][0] <= c.t - delay) cur = q.shift()[1];
		return { analog: false, throttle: 1, steer: cur, nitro, corner };
	};
}
// its best lap over many ways of steering, with steering help on and off, on the middle or the racing line
export function bestNeverBrakes(world, P, nitro, path = null) {
	let best = { best: Infinity };
	for (const p of path ? [null, path] : [null]) for (const assist of [0, 1]) for (const base of [3, 6, 10]) for (const lookK of [.15, .3, .5]) for (const th of [.1, .3, .6]) {
		const Pp = { ...P, assist }, r = laps(world, neverBrakesDriver(world, Pp, { base, lookK, th, nitro, path: p }), Pp);
		if (r.best < best.best) best = { ...r, assist, base, lookK, th, line: p ? 'racing' : 'middle' };
	}
	return best;
}

// drifts the bends, fires nitro on the straights
export function driftNitroBot(world, P, { grip = 1, kStart = .012, straight = .004, path = null } = {}) {
	const k = (s) => abs(world.road.curvature(s));
	return createBot(world, P, {
		grip: P.aLat*grip, path,
		drift: (c, kappa) => abs(kappa) > kStart && k(c.s + 15) > kStart*.8,
		nitro: (c) => !c.drifting && k(c.s + 30) < straight && k(c.s + 60) < straight,
	});
}
export function bestDriftNitro(world, P, path = null) {
	let best = { best: Infinity };
	for (const p of path ? [null, path] : [null]) for (const grip of [.95, 1.05, 1.1, 1.2]) for (const kStart of [.008, .012, .02]) for (const straight of [.003, .006]) {
		const r = laps(world, driftNitroBot(world, P, { grip, kStart, straight, path: p }), P);
		if (r.best < best.best) best = { ...r, grip, kStart, straight };
	}
	return best;
}
// the clean bot firing its starting nitro on the straights: no drifting
export const gripNitroBot = (world, P, path = null) => { const k = (s) => abs(world.road.curvature(s)); return createBot(world, P, { path, nitro: (c) => k(c.s + 30) < .004 && k(c.s + 60) < .004 }); };
// a rough keyboard driver with corner speed: Q and A held all the race, steering with the arrows 0.2 s late
export function bestCornerSpeed(world, P, path = null) {
	let best = { best: Infinity };
	for (const p of path ? [null, path] : [null]) for (const base of [3, 6, 10]) for (const lookK of [.15, .3, .5]) for (const th of [.1, .3, .6]) {
		const Pp = { ...P, assist: 1 }, r = laps(world, neverBrakesDriver(world, Pp, { base, lookK, th, path: p, corner: true }), Pp);
		if (r.best < best.best) best = { ...r, base, lookK, th, line: p ? 'racing' : 'middle' };
	}
	return best;
}
// the same rough driver, the lap time of its median way of steering: what a typical rough player gets
export function medianCornerSpeed(world, P) {
	const all = [];
	for (const base of [3, 6, 10]) for (const lookK of [.15, .3, .5]) for (const th of [.1, .3, .6]) { const Pp = { ...P, assist: 1 }; all.push(laps(world, neverBrakesDriver(world, Pp, { base, lookK, th, corner: true }), Pp)); }
	all.sort((a, b) => a.best - b.best);
	return all[Math.floor(all.length/2)];
}
