// A rival: follows the racing line, picks its speed from the profile, drifts in the bends and fires nitro where the
// road ahead needs no braking. It uses the same car and the same rules as the player: it only sends inputs.
import { wrapAngle, clamp } from '../driving/trackModel.js';
import { random } from './random.js';

const { abs, sin, atan2, min, max, hypot, sign } = Math;

// skill: share of the grip used for speed. drift: 0 never, 1 every bend that suits it. nitro: 0 never, 1 eagerly.
// errors: how often and how badly it misjudges. side: preferred lane offset, metres
export function createRival(world, line, profile, P, { skill = .9, drift = .5, nitro = .5, errors = .3, seed = 1, margin = world.surf.roadHalf - .6 } = {}) {
	const { road } = world, rnd = random(seed);
	const st = { lane: 0, laneWant: 0, mistakeT: 0, mistake: 1, nextMistake: 8 + rnd()*10, driftZone: false, catchUp: 1 };
	const profileAt = (s) => profile.at(s);
	// the profile already brakes before each bend: read it a little ahead, for the time the car needs to respond
	const targetSpeed = (c) => profileAt(c.s + 2 + max(c.v, 0)*.25);
	const drive = (c, ctx = {}) => {
		const v = max(abs(c.v), 1), dt = ctx.dt ?? 1/120;
		// lane: room for the others. Move away from a car close ahead or alongside
		st.laneWant = 0;
		let follow = 1e9, alongside = false;
		const near = [];
		for (const o of ctx.others ?? []) {
			let ds = o.s - c.s; if (ds > road.length/2) ds -= road.length; if (ds < -road.length/2) ds += road.length;
			const dd = o.d - c.d;
			// a car close ahead in the same lane: do not run into it, hold back to its speed
			if (ds > 1 && ds < 8 + v*.6 && abs(dd) < 2.3) follow = min(follow, o.v + (ds - 7)*.6);
			if (ds > -7 && ds < 7) { near.push({ o, ds }); if (abs(dd) < 4) alongside = true; }
			if (ds > -5 && ds < 4 + v*.5 && abs(dd) < 2.6) {
				const away = dd > 0 ? -1 : 1, room = away > 0 ? margin - c.d : margin + c.d;
				st.laneWant += (room > 2 ? away : -away)*(2.8 - abs(dd))*1.1;
			}
		}
		st.lane += clamp(st.laneWant - st.lane, -2.5*dt, 2.5*dt);
		// small human errors: now and then a bend taken a little too slow or a line a little wide
		st.nextMistake -= dt;
		if (st.nextMistake <= 0) { st.mistakeT = .8 + rnd()*1.2; st.mistake = 1 - errors*(.03 + .05*rnd()); st.wide = (rnd() - .5)*errors*2.5; st.nextMistake = 6 + rnd()*14/(errors + .2); }
		const err = st.mistakeT > 0 ? st.mistake : 1, wide = st.mistakeT > 0 ? st.wide : 0;
		if (st.mistakeT > 0) st.mistakeT -= dt;
		// steering: pure pursuit on the line plus the lane
		const look = 5 + v*.3, sa = c.s + look;
		let dl = clamp(line.offset(sa) + st.lane + wide + (ctx.bias ?? 0), -margin, margin);
		// a car alongside: keep 2.7 m from it on my own side; with no room there, drop back behind it
		for (const { o, ds } of near) {
			const side = sign(c.d - o.d) || 1;
			if (abs(dl - o.d) < 2.7) dl = clamp(o.d + side*2.7, -margin, margin);
			if (abs(dl - o.d) < 2.4 && ds > -2) follow = min(follow, o.v - 1.5);
		}
		const [tx, , tz] = road.at(sa, dl), err2 = wrapAngle(atan2(tz - c.z, tx - c.x) - c.thM), dist = hypot(tx - c.x, tz - c.z);
		const kappa = 2*sin(err2)/max(dist, 1);
		const input = { analog: true, throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
		// speed
		const want = min(targetSpeed(c)*skill*err*(ctx.catchUp ?? 1), max(follow, 3));
		const gap = want - c.v;
		if (gap > .3) input.throttle = clamp(gap/2.5); else if (gap < -1.2) input.brake = clamp(-gap/5);
		// drift: in bends of the right size, if it does not need more than the drift can give
		const kAhead = abs(line.curvature(c.s + 8)), vMin = 68/3.6;
		if (c.drifting) {
			const f = c.side*kappa*v*v/P.aLat, fN = P.fNeutral, su = f >= fN ? (f - fN)/(P.fIn - fN) : (f - fN)/(fN - P.fCounter);
			const outward = sign(c.d)*sin(wrapAngle(c.thM - road.heading(c.s))) > 0;
			if ((su < -.95 && c.driftTime > .5) || (abs(c.d) > margin - .8 && outward)) { input.steer = 0; input.drift = false; } // straighten up before the barrier
			else { input.steer = c.side*clamp(su, -1, 1); if (abs(input.steer) < .2) input.steer = c.side*.2; input.drift = true; }
		} else {
			const w = kappa*v, lim = min(v/P.rMin, P.aLat/v);
			input.steer = clamp(w/lim, -1, 1);
			// a drift: once per bend it decides whether to drift it. The bend must need under 88 percent of the grip
			const need = kAhead*c.v*c.v/P.aLat, bend = c.v > vMin && kAhead > 1/110 && need > .35 && need < .88;
			if (bend && !st.inBend) st.driftThis = rnd() < drift;
			st.inBend = bend;
			if (bend && st.driftThis && !alongside) input.drift = true;
		}
		// nitro: only where the next stretch needs no braking
		if (nitro > 0 && c.bar > .15 && !c.drifting) {
			let free = true;
			for (let k = 0; k < 30 + v*1.2; k += 6) if (profile.roomAt(c.s + k)*skill < c.v*1.05 + 3) { free = false; break; } // nothing ahead needs braking
			if (free && (c.burning || c.bar > .45 - nitro*.25)) input.nitro = true;
		}
		return input;
	};
	drive.state = st;
	return drive;
}
