// Weapons: pickups on the road, missiles that home on a locked car, mines that shoot straight and then lie in the way.
// Pure numbers, no three.js, like the rest of the race, so whole armed races run in tests (and later on a server).
//
// The dodge. A missile follows its target all the way, and hits, unless the car breaks the lock at the right moment: from
// dodgeOpen to dodgeShut seconds before the missile arrives, by starting a drift or by a sharp swerve (it changes how
// hard it is turning, adding up to `swerve` m/s of sideways speed). A turn already being held does not count. Before that
// the missile just keeps following; after it there is no time left.
// Normal driving round a bend rarely counts as a swerve. A rule by pure geometry was tried first: on this circuit it missed
// half the cars that did nothing at all, because every bend moves a car sideways.
import { strike } from '../driving/carModel.js';
import { wrapAngle, clamp } from '../driving/trackModel.js';
import { random } from './random.js';

const { abs, min, max, hypot, cos, sin, atan2, sign } = Math;

export const ITEMS = {
	// pickups: rows across the four lanes. The same order never lines up from one row to the next
	rows: [
		[215, ['missile', 'nitro', 'mine', 'missile']], [560, ['mine', 'missile', 'nitro', 'mine']], [850, ['nitro', 'mine', 'missile', 'nitro']],
		[1150, ['missile', 'nitro', 'mine', 'missile']], [1540, ['mine', 'missile', 'nitro', 'mine']],
	],
	respawn: 5, reach: 2, nitro: .25, carry: 2, // seconds away, metres either side, share of the bar, most of each weapon held
	start: 1, armAfter: 4, // everyone starts with one missile; nothing fires for the first seconds, while the cars are bunched
	// missiles
	lockFrom: 8, lockTo: 150, lockAngle: 35*Math.PI/180, lockTime: .5,
	missileSpeed: 105, missilePull: 110, missileSide: 16, missileLife: 7, flight: 1.3, dodgeOpen: 1, dodgeShut: .2, swerve: 6, missileKeep: .35, missileStun: .9,
	dodgeBonus: .1,
	// mines
	mineSpeed: 45, mineAir: .8, mineReach: 1.7, mineLife: 40, minesOut: 3, mineKeep: .5, mineStun: .6,
	shield: 3, // after a hit nothing else can hit the car for this long
	playerGrace: 8, // rivals leave at least this long between missiles at a player
};

// how rivals handle weapons: wait before firing (s), chance to dodge a missile, chance to see a mine in time
export const WEAPON_SKILL = {
	easy: { wait: [3, 7], dodge: .1, see: .45, hunt: .4 },
	normal: { wait: [1.5, 4.5], dodge: .2, see: .7, hunt: .7 },
	hard: { wait: [.6, 2.2], dodge: .35, see: .9, hunt: 1 },
};

// tell(msg): an online race. What happens to a car is decided by the computer that drives it, so a dodge is judged by what its
// driver saw; the others are told and only show it. `remote`: a car driven on another computer
// cars: the race's cars ({ c, player, finish, number, ... }). emit(type, car, more): the race's events
export function createItems(world, cars, emit, { seed = 1, difficulty = 'normal', line = null, P, tell = null } = {}) {
	const { road, surf, layout } = world, L = road.length, I = ITEMS, K = WEAPON_SKILL[difficulty] ?? WEAPON_SKILL.normal;
	const rnd = random(seed*17 + 5), between = ([a, b]) => a + rnd()*(b - a);
	const lane = layout?.lane ?? 6, edge = surf.barrier - 1.2;
	const boxes = I.rows.flatMap(([s, kinds]) => kinds.map((kind, i) => {
		const d = (i - (kinds.length - 1)/2)*lane, [x, y, z] = road.at(s, d);
		return { kind, s, d, x, y, z, away: 0 };
	}));
	const api = { boxes, missiles: [], mines: [], t: 0, rules: I };
	const armed = () => api.t > I.armAfter;
	let nextId = 1;
	const newId = (car) => tell ? `${cars.indexOf(car)}_${nextId++}` : nextId++, at = (car) => cars.indexOf(car);
	const gap = (from, to) => { let ds = to - from; if (ds > L/2) ds -= L; if (ds < -L/2) ds += L; return ds; };
	for (const car of cars) Object.assign(car, {
		missiles: I.start, mines: 0, lock: null, lockT: 0, locked: false, stunT: 0, shieldT: 0, struck: 0, hitAt: -1e9, pressM: false, pressN: false,
		ai: { bias: 0, missileWait: between(K.wait), mineWait: between(K.wait), dodgeT: 0, dodgeIn: -1, dodgeSide: 0, seen: new Map() },
	});
	const out = (car) => car.finish !== null || !!car.gone; // a car that has finished neither shoots nor can be shot

	const hurt = (car, keep, stun) => {
		if (car.shieldT > 0 || out(car)) { emit('shielded', car); return false; }
		strike(car.c, P, min(.9, keep + (car.keep ?? 0))); car.stunT = stun; car.shieldT = I.shield; car.struck++; car.hitAt = api.t; car.locked = false; car.lock = null; car.lockT = 0;
		return true;
	};

	// the car ahead that the missile would take: the nearest one ahead on the road and in front of the nose
	const aim = (car) => {
		let best = null, near = I.lockTo;
		for (const o of cars) {
			if (o === car || out(o)) continue;
			const ds = gap(car.c.s, o.c.s); if (ds < I.lockFrom || ds > near) continue;
			if (abs(wrapAngle(atan2(o.c.z - car.c.z, o.c.x - car.c.x) - car.c.thN)) > I.lockAngle) continue;
			best = o; near = ds;
		}
		return best;
	};
	const fireMissile = (car) => {
		if (car.missiles <= 0) { emit('empty', car, { kind: 'missile' }); return false; }
		if (!car.locked) { emit('noLock', car); return false; } // the missile is kept
		car.missiles--;
		const m = launch(newId(car), car, car.lock);
		tell?.({ k: 'm', id: m.id, o: at(car), t: at(car.lock) });
		return true;
	};
	const launch = (id, car, target) => {
		const { c } = car, m = { id, owner: car, target, s: c.s, d: c.d, v: max(c.v, 0) + 25, age: 0, open: false, lost: false, turn0: 0, swung: 0, drifting: false, vd: 0, tti: 9, x: c.x, y: c.y + .8, z: c.z, th: c.thN };
		api.missiles.push(m);
		target.shotAt = api.t;
		emit('missileFire', car, { missile: m, target });
		return m;
	};
	const fireMine = (car) => {
		if (car.mines <= 0) { emit('empty', car, { kind: 'mine' }); return false; }
		if (!armed()) return false;
		const { c } = car; car.mines--;
		const q = lay({ id: newId(car), owner: car, x: c.x + cos(c.thN)*2.4, z: c.z + sin(c.thN)*2.4, s: c.s, d: c.d, th: c.thN, v: max(c.v, 0) + I.mineSpeed, age: 0, flying: true, y: c.y + .6 });
		tell?.({ k: 'n', id: q.id, o: at(car), x: q.x, z: q.z, s: q.s, d: q.d, th: q.th, v: q.v });
		return true;
	};
	const lay = (q) => {
		const car = q.owner; api.mines.push(q);
		const mine = api.mines.filter((k) => k.owner === car); if (mine.length > I.minesOut) api.mines.splice(api.mines.indexOf(mine[0]), 1);
		emit('mineFire', car, { mine: q });
		return q;
	};

	// before the car is driven: the fire keys (each press fires once), a struck car rolls, and the rivals' own choices.
	// computer: this car is driven by the computer
	api.control = (car, input, dt, computer) => {
		car.stunT = max(0, car.stunT - dt); car.shieldT = max(0, car.shieldT - dt);
		if (!out(car)) {
			const target = aim(car);
			if (target !== car.lock) { car.lock = target; car.lockT = 0; car.locked = false; }
			if (target && car.missiles > 0 && armed()) { car.lockT += dt; if (!car.locked && car.lockT >= I.lockTime) { car.locked = true; emit('locked', car, { target }); } } else { car.lockT = 0; car.locked = false; }
			if (computer) input = think(car, input, dt);
			else {
				if (input.missile && !car.pressM) fireMissile(car);
				if (input.mine && !car.pressN) fireMine(car);
			}
		}
		car.pressM = !!input.missile; car.pressN = !!input.mine;
		if (car.stunT > 0) input = { ...input, throttle: 0, nitro: false, drift: false, slide: false };
		return input;
	};

	// a rival's choices. It only presses the same two buttons and steers; the rules are the player's
	const think = (car, input, dt) => {
		const { c, ai } = car;
		if (car.locked) {
			ai.missileWait -= dt;
			const tooSoon = car.lock.human && api.t - (car.lock.shotAt ?? -1e9) < I.playerGrace, already = api.missiles.some((m) => m.target === car.lock) || car.lock.shieldT > 0;
			if (ai.missileWait <= 0 && !tooSoon && !already) { fireMissile(car); ai.missileWait = between(K.wait); }
		}
		if (car.mines > 0) {
			ai.mineWait -= dt;
			if (ai.mineWait <= 0) {
				let worth = false;
				for (const o of cars) { if (o === car || out(o)) continue; const ds = gap(c.s, o.c.s); if (ds > 12 && ds < 60 ? abs(wrapAngle(atan2(o.c.z - c.z, o.c.x - c.x) - c.thN)) < .05 : ds < -8 && ds > -60) worth = true; }
				if (worth) { fireMine(car); ai.mineWait = between(K.wait); }
			}
		}
		// dodging: decided once, when the missile commits (see step), after a short reaction time
		if (ai.dodgeIn >= 0) { ai.dodgeIn -= dt; if (ai.dodgeIn < 0) ai.dodgeT = .5; }
		if (ai.dodgeT > 0) { ai.dodgeT -= dt; return { ...input, steer: ai.dodgeSide, drift: false, analog: true }; }
		return input;
	};
	// where a rival would like to be beside its line: towards a useful pickup, away from a mine it has seen
	api.bias = (car, dt) => {
		const { c, ai } = car; let want = 0;
		if (!out(car)) {
			let near = 70;
			for (const b of boxes) {
				if (b.away > 0) continue;
				const ds = gap(c.s, b.s); if (ds < 6 || ds > near) continue;
				if (b.kind === 'nitro' ? c.bar > .8 : car[b.kind + 's'] >= I.carry) continue;
				const off = b.d - line.offset(b.s); if (abs(off) > 4.5*K.hunt) continue;
				if (ds < near || abs(off) < abs(want)) { near = ds; want = off; }
			}
			for (const q of api.mines) {
				if (q.flying || q.owner === car) continue;
				const ds = gap(c.s, q.s); if (ds < 0 || ds > 75) { if (ds < 0) ai.seen.delete(q.id); continue; }
				if (!ai.seen.has(q.id)) ai.seen.set(q.id, rnd() < K.see);
				if (!ai.seen.get(q.id)) continue;
				const here = line.offset(q.s) + want, off = here - q.d;
				if (abs(off) < 3.4) { const side = abs(q.d) > 7 ? -sign(q.d) : sign(off) || 1; want = q.d + side*3.6 - line.offset(q.s); }
			}
		}
		ai.bias += clamp(want - ai.bias, -6*dt, 6*dt);
		return ai.bias;
	};

	// has the car broken the lock? A person: a new drift or a sharp swerve. A rival only when it dodges on purpose, .2 s into
	// its swerve: by the same rule as a person, missiles missed by luck as it moved over for a pickup, and real dodges mostly failed
	const broke = (car, m) => car.human ? (car.c.drifting && !m.drifting) || abs(m.swung) > I.swerve : car.ai.dodgeT > 0 && car.ai.dodgeT < .3;

	const closest = (c, x, z) => { const t = clamp((x - c.x)*cos(c.thN) + (z - c.z)*sin(c.thN), -1.4, 1.4); return hypot(x - c.x - cos(c.thN)*t, z - c.z - sin(c.thN)*t); };

	// after the cars have moved
	api.step = (dt) => {
		api.t += dt;
		for (const b of boxes) {
			if (b.away > 0) { b.away -= dt; continue; }
			for (const car of cars) {
				if (car.remote || out(car) || abs(car.c.d - b.d) > I.reach || abs(gap(car.c.s, b.s)) > 1.6) continue;
				if (b.kind === 'nitro') { if (car.c.bar >= .999) continue; car.c.bar = min(1, car.c.bar + I.nitro); }
				else { if (car[b.kind + 's'] >= I.carry) continue; car[b.kind + 's']++; }
				b.away = I.respawn; emit('pickup', car, { kind: b.kind, box: b }); tell?.({ k: 'b', i: at(car), b: boxes.indexOf(b) }); break;
			}
		}
		for (const m of api.missiles) {
			const t = m.target, c = t.c, dWas = m.d;
			m.age += dt; m.v = m.v < I.missileSpeed ? min(I.missileSpeed, m.v + I.missilePull*dt) : max(I.missileSpeed, m.v - 20*dt);
			const ds = gap(m.s, c.s), along = c.v*cos(wrapAngle(c.thM - road.heading(c.s)));
			// fired from close by it holds back, so there is always a warning and the whole dodge window: at least `flight` seconds
			const v = m.age < I.flight ? min(m.v, along + max(0, ds - 1.5)/max(.05, I.flight - m.age)) : m.v;
			m.tti = ds/max(8, v - along);
			if (!m.open && m.tti < I.dodgeOpen) {
				m.open = true; m.turn0 = c.v*c.pathRate; m.swung = 0; m.drifting = c.drifting;
				emit('dodgeNow', t, { missile: m });
				if (!t.human && !t.remote && rnd() < K.dodge) { t.ai.dodgeIn = .05 + rnd()*.2; t.ai.dodgeSide = abs(c.d) > 5 ? -sign(c.d) : rnd() < .5 ? -1 : 1; }
			}
			if (!c.drifting) m.drifting = false;
			if (m.open) m.swung += (c.v*c.pathRate - m.turn0)*dt; // how much its turning has changed since, as sideways speed
			if (!t.remote && m.open && !m.lost && m.tti > I.dodgeShut && broke(t, m)) { m.lost = true; m.vd = -sign(m.swung || c.side)*4; emit('lockBroken', t, { missile: m }); tell?.({ k: 'l', id: m.id, vd: m.vd }); }
			if (m.lost) m.d = clamp(m.d + m.vd*dt, -edge, edge); // it flies on past the car, on the side the car left
			else { const side = m.open ? 60 : I.missileSide; m.d += clamp(c.d - m.d, -side*dt, side*dt); }
			m.s = road.wrapS(m.s + v*dt);
			const [x, y, z] = road.at(m.s, m.d);
			m.th = road.heading(m.s) + atan2((m.d - dWas)/dt, max(m.v, 1)); m.x = x; m.z = z;
			m.y = y + .7 + 1.1*Math.exp(-(((m.age - .35)/.3)**2)) + (m.tti > .5 ? .5 : m.tti); // over the cars between, down at the end
			if (out(t) || m.age > I.missileLife) { m.dead = true; emit('missileGone', m.owner, { missile: m }); continue; }
			if (t.remote) { if (gap(m.s, c.s) <= 1.5) { m.wait = (m.wait ?? 0) + dt; if (m.wait > 1.5) m.dead = true; if (!m.lost) m.s = road.wrapS(c.s - 1.5); } continue; } // its own computer says how it ends
			if (gap(m.s, c.s) <= 1.5) { // it has reached the car, or the place where it thought the car would be
				m.dead = true;
				let hit = false;
				if (!m.lost) { if (hit = hurt(t, I.missileKeep, I.missileStun)) emit('missileHit', t, { missile: m, by: m.owner }); }
				else { c.bar = min(1, c.bar + I.dodgeBonus); emit('missileDodged', t, { missile: m, by: m.owner }); }
				tell?.({ k: 'e', id: m.id, i: at(t), o: at(m.owner), hit, dodged: m.lost });
			}
		}
		if (api.missiles.some((m) => m.dead)) api.missiles = api.missiles.filter((m) => !m.dead);
		for (const q of api.mines) {
			q.age += dt;
			if (q.flying) {
				q.x += cos(q.th)*q.v*dt; q.z += sin(q.th)*q.v*dt;
				const loc = road.locate(q.x, q.z, q.s + q.v*dt); q.s = loc.s; q.d = loc.d;
				const k = q.age/I.mineAir; q.y = road.height(q.s) + .6*(1 - k) + .15;
				if (abs(q.d) > edge || k >= 1) { q.flying = false; q.d = clamp(q.d, -edge, edge); const [x, y, z] = road.at(q.s, q.d); q.x = x; q.y = y; q.z = z; q.landed = q.age; emit('mineLands', q.owner, { mine: q }); }
			} else if (q.age > I.mineLife) { q.dead = true; continue; }
			for (const car of cars) { // never its owner: you can drive past your own mine, and it lies there for the others
				if (car === q.owner || car.remote || out(car) || abs(car.c.x - q.x) > 5 || abs(car.c.z - q.z) > 5 || closest(car.c, q.x, q.z) > I.mineReach) continue;
				q.dead = true; const hit = hurt(car, I.mineKeep, I.mineStun); if (hit) emit('mineHit', car, { mine: q, by: q.owner, direct: q.flying }); tell?.({ k: 'x', id: q.id, i: at(car), o: at(q.owner), hit }); break;
			}
		}
		if (api.mines.some((q) => q.dead)) api.mines = api.mines.filter((q) => !q.dead);
	};
	// online: what another computer says happened to a car it drives
	const shown = (car) => { car.struck++; car.hitAt = api.t; car.shieldT = I.shield; };
	api.receive = (m) => {
		const car = cars[m.i], by = cars[m.o];
		if (m.k === 'm' && by?.remote && cars[m.t] && cars[m.t] !== by) launch(m.id, by, cars[m.t]);
		else if (m.k === 'n' && by?.remote && [m.x, m.z, m.s, m.d, m.th, m.v].every(Number.isFinite)) lay({ id: m.id, owner: by, x: m.x, z: m.z, s: m.s, d: m.d, th: m.th, v: m.v, age: 0, flying: true, y: road.height(m.s) + .6 });
		else if (m.k === 'b' && car?.remote && boxes[m.b]) { boxes[m.b].away = I.respawn; emit('pickup', car, { kind: boxes[m.b].kind, box: boxes[m.b] }); }
		else if (m.k === 'l') { const q = api.missiles.find((k) => k.id === m.id); if (q?.target.remote && !q.lost) { q.lost = true; q.vd = m.vd; emit('lockBroken', q.target, { missile: q }); } }
		else if (m.k === 'e' && car?.remote && by) { api.missiles = api.missiles.filter((k) => k.id !== m.id); if (m.hit) { shown(car); emit('missileHit', car, { by }); } else if (m.dodged) emit('missileDodged', car, { by }); }
		else if (m.k === 'x' && car?.remote && by) { api.mines = api.mines.filter((k) => k.id !== m.id); if (m.hit) { shown(car); emit('mineHit', car, { by }); } }
	};
	// the missile nearest to hitting this car, for the warning
	api.incoming = (car) => { let worst = null; for (const m of api.missiles) if (m.target === car && (!worst || m.tti < worst.tti)) worst = m; return worst; };
	return api;
}
