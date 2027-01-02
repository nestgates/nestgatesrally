// The race: grid, five lights, laps, checkpoints, positions, slipstream, contact between cars, catch up, finish.
// Pure numbers, no three.js, so whole races run in tests. The browser feeds the player's input and draws the result.
import { createCar, stepCar } from '../driving/carModel.js';
import { wrapAngle, clamp, smoothstep } from '../driving/trackModel.js';
import { START_METRE } from '../driving/world.js';
import { racingLine, speedProfile } from './racingLine.js';
import { createRival } from './rivalDriver.js';
import { random } from './random.js';
import { createItems } from './items.js';

const { abs, min, max, hypot, cos, sin, atan2, sign, floor } = Math;
const KMH = 1/3.6;

// careful, balanced, brave. Tuned so a rival's best lap alone is Easy 49 to 53 s, Normal 44 to 47 s, Hard 40 to 42 s
export const DIFFICULTY = {
	easy: { skill: [.83, .85, .865], drift: [.2, .3, .4], nitro: [.25, .35, .45], errors: [.7, .6, .5], react: [.35, .65], catchUp: true },
	normal: { skill: [.87, .885, .9], drift: [.45, .6, .8], nitro: [.45, .6, .8], errors: [.45, .35, .3], react: [.25, .45], catchUp: true },
	hard: { skill: [.96, .975, .99], drift: [.75, .9, 1], nitro: [.8, .9, 1], errors: [.2, .12, .08], react: [.15, .3], catchUp: false },
};
export const RIVALS = [
	{ name: 'Keza', number: 7, color: 0x2f5fa8, roof: 0x16243d, character: 'careful' },
	{ name: 'Amani', number: 21, color: 0xc8462c, roof: 0x3a1a12, character: 'balanced' },
	{ name: 'Ganza', number: 44, color: 0x3d8a5a, roof: 0x14301f, character: 'brave' },
];
export const CHECKPOINTS = 8;
const NEAR = { from: 1.9, to: 5, speed: 90*KMH }; // near miss: the gap between the middles of the cars, and the least speed
const LIGHT_GAP = 1, PERFECT = .3, SLIP_FILL = .045, NEAR_MISS = .04, CLEAN_LAP = 1/3, CAR_R = .98, CIRCLES = [-1.45, 0, 1.45];

let cache = null; // the line and the profiles only depend on the road and the tuning
// prepareRace: plan them now (during loading), not on the first start, where it froze the picture for about 0.14 s
export const prepareRace = (world, P) => { linesFor(world, P); };
function linesFor(world, P) {
	if (cache && cache.world === world && cache.P === P) return cache;
	const line = racingLine(world.road, P);
	return cache = { world, P, line, profile: speedProfile(world.road, line, P, world.surf) };
}

// options: { mode: 'race' | 'trial', difficulty, laps, seed, playerDriver (for tests), ghost: best lap samples }
// weapons: pickups, missiles and mines (race/items.js). playerP: the player's own tuning, for the car they chose;
// playerKeep: added to the share of speed that car keeps when it is hit
// net: an online race (src/net). { entrants: [{ name, number, human, color, character }], me: index, host, goAt, tell(msg) }.
// Every computer drives its own car (the host also the computer rivals); the others' cars are `remote` and follow what arrives
// freeAt: free driving from that metre, no lights and no end (screenshots, ?s= and ?auto)
export function createRaceSim(world, P, { mode = 'race', difficulty = 'normal', laps = 3, seed = 1, playerDriver = null, ghost = null, playerName = 'You', freeAt = null, weapons = false, playerP = P, playerKeep = 0, net = null } = {}) {
	const { road } = world, L = road.length, rnd = random(seed), D = DIFFICULTY[difficulty] ?? DIFFICULTY.normal;
	const { line, profile } = linesFor(world, P);
	// the grid: two by two behind the line, the player at the back on the right
	const g = (world.layout?.lane ?? 5.6)/2; // the two middle lanes
	const slots = [[START_METRE - 8, -g], [START_METRE - 14, g], [START_METRE - 20, -g], [START_METRE - 26, g]];
	const cars = [];
	const add = (who, slot) => {
		const [s, d] = slot, c = createCar(world, { s, d, v: 0 });
		const car = { ...who, c, slot, dist: s - START_METRE, lap: 0, nextCp: 1, lapStart: 0, lapTimes: [], best: null, finish: null, hitsAtLap: 0, wrongT: 0, wrongWay: false,
			slipT: 0, slipping: false, near: {}, lastProgress: 0, stuckT: 0, react: 0, pressedAt: null, heldEarly: false, slowT: 0, contactT: {}, place: 0 };
		cars.push(car); return car;
	};
	const computer = (r, i, slot, more) => {
		const car = add({ ...r, player: false, ...more }, slot);
		car.driver = createRival(world, line, profile, P, { skill: D.skill[i], drift: D.drift[i], nitro: D.nitro[i], errors: D.errors[i], seed: seed*31 + i*7 + 1 });
		car.react = D.react[0] + rnd()*(D.react[1] - D.react[0]);
		return car;
	};
	if (net) net.entrants.forEach((e, i) => {
		if (e.human) add({ ...e, player: i === net.me, remote: i !== net.me, ...(i === net.me ? { P: playerP, keep: playerKeep, driver: playerDriver } : {}) }, slots[i]);
		else computer(e, max(0, RIVALS.findIndex((r) => r.number === e.number)), slots[i], { remote: !net.host });
	});
	else if (mode === 'race') RIVALS.forEach((r, i) => computer(r, i, slots[i]));
	const player = net ? cars[net.me] : add({ name: playerName, number: 1, player: true, human: true, P: playerP, keep: playerKeep, driver: playerDriver }, freeAt !== null ? [freeAt, 0] : mode === 'race' ? slots[3] : [START_METRE - 8, 0]);
	if (freeAt !== null) { player.c.v = 40/3.6; laps = 1e9; }
	const sim = {
		mode, difficulty, laps, cars, player, line, profile, events: [], t: 0, raceT: 0,
		state: freeAt !== null ? 'racing' : 'countdown', lights: 0, goAt: net?.goAt ?? 5*LIGHT_GAP + .5 + rnd()*1.0, net, finishedAt: null, done: false,
		ghost, ghostSamples: [], record: [], recordNext: 0, catchUp: D.catchUp && mode === 'race' && !net, // online there is no single player to keep the race close for
	};
	const emit = (type, car, more) => sim.events.push({ type, car, ...more });
	const items = weapons ? createItems(world, cars, emit, { seed, difficulty, line, P, tell: net?.tell }) : null;
	sim.items = items;
	[...cars].sort((p, q) => q.dist - p.dist).forEach((car, i) => { car.place = i + 1; }); // grid order until the lights go out

	// progress round the lap, unwrapped: it goes down when driving backwards
	const advance = (car, sWas) => {
		let ds = car.c.s - sWas; if (ds < -L/2) ds += L; if (ds > L/2) ds -= L;
		car.dist += ds;
		const cpLen = L/CHECKPOINTS;
		while (car.nextCp <= CHECKPOINTS && car.dist >= car.lap*L + car.nextCp*cpLen - (car.nextCp === CHECKPOINTS ? 0 : 0)) {
			if (car.nextCp === CHECKPOINTS) { // the line, with every checkpoint passed in order: a lap
				const time = sim.raceT - car.lapStart; car.lapTimes.push(time); car.lap++; car.nextCp = 1; car.lapStart = sim.raceT;
				if (car.best === null || time < car.best) car.best = time;
				const clean = car.c.hits === car.hitsAtLap; car.hitsAtLap = car.c.hits;
				emit('lap', car, { time, lap: car.lap, best: car.best === time });
				if (clean && mode === 'race' && car.lap < laps) { car.c.bar = min(1, car.c.bar + CLEAN_LAP); emit('cleanLap', car); }
				if (car.player) lapDone(time);
				if (car.lap >= laps && car.finish === null) { car.finish = sim.raceT; emit('finish', car, { place: cars.filter((q) => q.finish !== null).length }); net?.tell({ k: 'f', i: cars.indexOf(car), t: car.finish, best: car.best, laps: car.lapTimes }); }
			} else car.nextCp++;
		}
	};
	// time trial ghost: the player's position twenty times a second, the best lap kept
	const lapDone = (time) => {
		if (mode !== 'trial') return;
		if (!sim.ghost || time < sim.ghost.time) { sim.ghost = { time, samples: sim.record }; emit('newGhost', player, { time }); }
		sim.record = []; sim.recordNext = 0;
	};
	sim.ghostAt = (t) => {
		const g = sim.ghost?.samples; if (!g?.length) return null;
		const f = clamp(t*20, 0, g.length - 1), i = floor(f), a = g[i], b = g[min(i + 1, g.length - 1)], k = f - i;
		return { x: a[0] + (b[0] - a[0])*k, y: a[1] + (b[1] - a[1])*k, z: a[2] + (b[2] - a[2])*k, th: a[3] + wrapAngle(b[3] - a[3])*k };
	};

	// cars that touch push each other apart softly: no spin, a little speed lost by both
	const collide = () => {
		for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
			const A = cars[i], B = cars[j], a = A.c, b = B.c;
			if (A.gone || B.gone || (A.remote && B.remote)) continue;
			if (abs(a.x - b.x) > 6 || abs(a.z - b.z) > 6) continue;
			let nx = 0, nz = 0, deep = 0;
			for (const oa of CIRCLES) for (const ob of CIRCLES) {
				const ax = a.x + cos(a.thN)*oa, az = a.z + sin(a.thN)*oa, bx = b.x + cos(b.thN)*ob, bz = b.z + sin(b.thN)*ob;
				const dx = ax - bx, dz = az - bz, dist = hypot(dx, dz), over = 2*CAR_R - dist;
				if (over > 0) { nx += dx/max(dist, 1e-3)*over; nz += dz/max(dist, 1e-3)*over; deep = max(deep, over); }
			}
			if (deep <= 0) continue;
			const k = hypot(nx, nz) || 1; nx /= k; nz /= k;
			// a remote car is moved by its own computer, which sees the same contact
			if (!A.remote) { a.x += nx*deep/2; a.z += nz*deep/2; } if (!B.remote) { b.x -= nx*deep/2; b.z -= nz*deep/2; }
			const vax = cos(a.thM)*a.v, vaz = sin(a.thM)*a.v, vbx = cos(b.thM)*b.v, vbz = sin(b.thM)*b.v;
			const rel = (vax - vbx)*nx + (vaz - vbz)*nz;
			const key = j, was = A.contactT[key] ?? -1e9;
			if (rel < 0) {
				const jn = -1.2*rel/2; // equal cars, a soft bounce
				if (!A.remote) setVel(a, vax + nx*jn, vaz + nz*jn, jn); if (!B.remote) setVel(b, vbx - nx*jn, vbz - nz*jn, jn);
				// the car that leans in pays: it loses more speed than the one it pushes, so barging is never quicker
				const aIn = -(vax*nx + vaz*nz), bIn = vbx*nx + vbz*nz, pusher = aIn > bIn ? A : B, push = max(aIn, bIn);
				if (push > .2 && !pusher.remote) pusher.c.v *= 1 - min(.05, .02*push);
				if (sim.t - was > .5) { emit('carHit', A, { other: B, strength: -rel }); }
			}
			A.contactT[key] = sim.t;
			for (const q of [A, B]) { const loc = road.locate(q.c.x, q.c.z, q.c.s); q.c.s = loc.s; q.c.d = loc.d; }
		}
	};
	// a new velocity from a bump: the path turns a little, the nose keeps its angle to the path, both cars lose a bit
	const setVel = (c, vx, vz, jn) => {
		const speed = hypot(vx, vz)*(1 - min(.04, jn*.01)), dir = c.v >= 0 ? atan2(vz, vx) : atan2(-vz, -vx);
		const turn = clamp(wrapAngle(dir - c.thM), -.06, .06);
		c.thM = wrapAngle(c.thM + turn); c.thN = wrapAngle(c.thN + turn); c.v = sign(c.v || 1)*speed;
	};

	// how fast each rival may go: catch up help on Easy and Normal, never more than 4 percent, never in the last 300 m
	const catchUpFor = (car) => {
		if (!sim.catchUp || car.player) return 1;
		if (laps*L - car.dist < 300) return 1;
		const gap = car.dist - player.dist;
		if (gap < -60) return 1 + .04*smoothstep(60, 250, -gap);
		if (gap > 60) return 1 - .04*smoothstep(60, 250, gap);
		return 1;
	};

	// online: what the others need to know about the cars driven here, and the same from them. Numbers only, rounded
	const R3 = (v) => Math.round(v*1000)/1000;
	sim.snapshot = () => cars.flatMap((car, i) => { const c = car.c; return car.remote ? [] : [[i, R3(c.x), R3(c.z), R3(c.thN), R3(c.thM), R3(c.v), R3(c.pathRate), (c.drifting ? 1 : 0) + (c.burning ? 2 : 0) + (c.contact ? 4 : 0) + (c.wallSlowing ? 8 : 0) + (car.finish !== null ? 16 : 0), R3(c.power), R3(car.dist), car.lap, R3(c.steer)]]; });
	sim.hear = (t, list) => {
		for (const q of Array.isArray(list) ? list : []) {
			const car = cars[q?.[0]]; if (!car?.remote || !q.every((v) => Number.isFinite(v)) || (car.heard && t <= car.heard.t)) continue;
			car.heard = { t, x: q[1], z: q[2], thN: q[3], thM: q[4], v: q[5], pathRate: q[6], flags: q[7], power: q[8], dist: q[9], steer: q[11], at: sim.t }; car.lap = q[10];
		}
	};
	// a remote car: carried on from the last news along the same curve, and drawn smoothly towards it
	const follow = (car, dt) => {
		const q = car.heard, c = car.c; if (!q) return;
		const age = clamp(sim.raceT - q.t, 0, .6), mid = q.thM + q.pathRate*age/2, x = q.x + cos(mid)*q.v*age, z = q.z + sin(mid)*q.v*age;
		const silent = sim.raceT - q.t > .6, v = silent ? 0 : q.v;
		c.accel = (q.v - c.v)/max(dt, .05); c.x += cos(c.thM)*v*dt; c.z += sin(c.thM)*v*dt;
		const far = hypot(x - c.x, z - c.z) > 12, k = far ? 1 : 1 - Math.exp(-dt*9);
		c.x += (x - c.x)*k; c.z += (z - c.z)*k;
		c.thM = wrapAngle(c.thM + wrapAngle(q.thM + q.pathRate*age - c.thM)*k); c.thN = wrapAngle(c.thN + wrapAngle(q.thN + q.pathRate*age - c.thN)*k);
		c.v = v; c.pathRate = q.pathRate; c.steer = q.steer; c.drifting = !!(q.flags & 1); c.burning = !!(q.flags & 2); c.contact = !!(q.flags & 4); c.wallSlowing = !!(q.flags & 8); c.power = q.power;
		const loc = road.locate(c.x, c.z, far ? q.dist + START_METRE : c.s); c.s = loc.s; c.d = loc.d; c.y = road.height(c.s);
		const sf = world.surf.sample(c.s, c.d, c.x, c.z); c.surface = sf.name; c.grip = sf.grip; c.t += dt;
		car.dist = q.dist + q.v*age;
	};
	// a message that must not be lost: a finish, somebody gone, the end, or something about a weapon
	sim.receive = (m) => {
		const car = cars[m?.i];
		if (m.k === 'f' && car?.remote && car.finish === null) { car.finish = m.t; car.best = m.best; car.lapTimes = m.laps ?? []; car.lap = laps; emit('finish', car, {}); }
		else if (m.k === 'gone' && car?.remote && !car.gone) { car.gone = true; emit('gone', car); }
		else if (m.k === 'done' && !net?.host && !sim.done) { sim.rows = m.rows; sim.done = true; emit('done'); }
		else items?.receive(m);
	};
	// elapsed: seconds on the clock all players share since this race began. A slow computer never falls behind it
	sim.sync = (elapsed) => { if (sim.state === 'countdown') sim.t = max(sim.t, min(elapsed, sim.goAt)); else sim.raceT = max(sim.raceT, elapsed - sim.goAt); };

	sim.step = (dt, playerInput = {}) => {
		sim.t += dt; sim.events.length = 0;
		if (sim.waiting?.length) for (const m of sim.waiting.splice(0)) sim.receive(m); // what arrived since the last step, so its events are seen
		if (sim.state === 'countdown') {
			const lit = min(5, floor(sim.t/LIGHT_GAP));
			if (lit !== sim.lights) { sim.lights = lit; emit('light', null, { lights: lit }); }
			const pIn = player.driver ? player.driver(player.c, { dt }) : playerInput;
			player.heldEarly = (pIn.throttle ?? 0) > .5 && sim.t > 4*LIGHT_GAP; // held while the last lights are on
			if (sim.t >= sim.goAt) { sim.state = 'racing'; sim.lights = 0; emit('go'); for (const car of cars) car.lapStart = 0; if (player.heldEarly) { player.slowT = .9; emit('slowStart', player); } }
			return;
		}
		sim.raceT += dt;
		for (const car of cars) {
			const { c } = car, sWas = c.s;
			if (car.remote) { if (!car.gone) follow(car, dt); continue; }
			let input;
			if (car.player && !(car.finish !== null && sim.mode === 'race')) input = player.driver ? player.driver(c, { dt }) : playerInput;
			else {
				car.driver ??= createRival(world, line, profile, P, { skill: .86, drift: .4, nitro: .3, errors: 0, seed: 99 }); // the player's car after the finish
				const others = cars.filter((o) => o !== car && !o.gone).map((o) => o.c);
				input = sim.raceT < car.react && !car.player ? { analog: true } : car.driver(c, { dt, others, catchUp: catchUpFor(car), bias: items ? items.bias(car, dt) : 0 });
			}
			// the start: pressed in time is a perfect start, held too early spins the wheels. Free driving has no start
			if ((input.throttle ?? 0) > .5 && car.pressedAt === null) {
				car.pressedAt = sim.raceT;
				if (mode !== 'free' && freeAt === null && !car.heldEarly && car.pressedAt < PERFECT) { c.kickT = 1; emit('perfectStart', car); }
			}
			if (car.slowT > 0) { car.slowT -= dt; input = { ...input, throttle: (input.throttle ?? 0)*.35 }; }
			if (items) input = items.control(car, input, dt, !car.player);
			stepCar(c, input, dt, car.P ?? P, world);
			for (const e of c.events) emit(e.type, car, e);
			c.events.length = 0;
			advance(car, sWas);
			// wrong way: moving against the road for a second
			const back = cos(wrapAngle(c.thM - road.heading(c.s)))*sign(c.v) < -.2 && abs(c.v) > 2;
			car.wrongT = back ? car.wrongT + dt : 0;
			const wrong = car.wrongT > 1;
			if (wrong !== car.wrongWay) { car.wrongWay = wrong; if (car.player) emit(wrong ? 'wrongWay' : 'rightWay', car); }
			// stuck: no progress for a while
			if (car.dist > car.lastProgress + 2) { car.lastProgress = car.dist; car.stuckT = 0; } else car.stuckT += dt;
		}
		collide();
		if (items) items.step(dt);
		// slipstream and near misses between cars
		for (const A of cars) {
			const a = A.c; let behind = false;
			if (A.remote) continue;
			for (const B of cars) {
				if (A === B || B.gone) continue;
				const b = B.c; let ds = b.s - a.s; if (ds > L/2) ds -= L; if (ds < -L/2) ds += L;
				const dd = abs(b.d - a.d);
				if (ds > 4 && ds < 30 && dd < 2 && a.v > 70*KMH) behind = true;
				// near miss: passing a rival close (a car width or so of air between them), without touching
				const side = sign(ds), was = A.near[B.number] ?? side;
				if (side !== was && side < 0 && abs(ds) < 10 && dd > NEAR.from && dd < NEAR.to && a.v > NEAR.speed && sim.t - (A.contactT[cars.indexOf(B)] ?? B.contactT[cars.indexOf(A)] ?? -1e9) > 1 && mode === 'race') {
					a.bar = min(1, a.bar + NEAR_MISS); emit('nearMissCar', A, { other: B });
				}
				A.near[B.number] = side;
			}
			A.slipT = behind ? A.slipT + dt : 0;
			const slip = A.slipT > .5;
			if (slip) a.bar = min(1, a.bar + SLIP_FILL*dt);
			if (slip && !A.slipping) emit('slipstream', A);
			A.slipping = slip;
		}
		// positions: finished cars by time, the rest by distance
		const order = [...cars].sort((p, q) => (p.finish ?? (p.gone ? 2e9 : 1e9)) - (q.finish ?? (q.gone ? 2e9 : 1e9)) || q.dist - p.dist);
		order.forEach((car, i) => { car.place = i + 1; });
		// the ghost
		if (mode === 'trial' && player.lap < laps) {
			const lt = sim.raceT - player.lapStart;
			if (lt >= sim.recordNext) { const c = player.c; sim.record.push([c.x, c.y, c.z, c.thN]); sim.recordNext += 1/20; }
		}
		// the end: everyone home, or 20 s after the player
		if (player.finish !== null && sim.finishedAt === null) { sim.finishedAt = sim.raceT; emit('playerFinish', player, { place: player.place }); }
		if (net) { // the host ends it: everyone home or gone, or 45 s after the first person
			const home = cars.filter((q) => q.human && q.finish !== null).map((q) => q.finish);
			if (net.host && !sim.done && (cars.every((q) => q.finish !== null || q.gone) || (home.length && sim.raceT - min(...home) > 45))) { sim.rows = sim.results(); sim.done = true; emit('done'); net.tell({ k: 'done', rows: sim.rows }); }
		} else if (sim.finishedAt !== null && !sim.done && (cars.every((q) => q.finish !== null) || sim.raceT - sim.finishedAt > 20)) { sim.done = true; emit('done'); }
	};
	// results: unfinished cars get a time from their pace so far
	sim.results = () => sim.rows ? sim.rows.map((r) => ({ ...r, player: r.number === player.number })) : [...cars].map((car) => {
		const total = car.gone ? null : car.finish ?? (car.dist > 0 ? sim.raceT*(laps*L)/car.dist : null);
		return { name: car.name, number: car.number, player: car.player, time: total, estimated: car.finish === null, human: !!car.human, best: car.best, laps: car.lapTimes.slice() };
	}).sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9)).map((r, i) => ({ ...r, place: i + 1 }));
	return sim;
}
