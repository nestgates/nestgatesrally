// The arcade car: one body, two directions. thN is where the nose points, thM where the car really moves.
// Their gap is the drift angle. Pure numbers, no three.js. Angles right positive, see trackModel.js.
import { wrapAngle, clamp, smoothstep, mix } from './trackModel.js';

const { abs, sin, cos, sign, min, max, exp, atan2, hypot, sqrt, PI } = Math;
const DEG = PI/180, KMH = 1/3.6, HALF_WIDTH = 1.0;

// a smooth curve through (-1, a), (0, b), (1, c)
export const through3 = (a, b, c, x) => b + x*(c - a)/2 + x*x*((a + c)/2 - b);

export function createCar(world, { s = 90, d = 0, v = 0, bar = 1/3 } = {}) {
	const [x, , z] = world.road.at(s, d), th = world.road.heading(s);
	const c = {
		x, z, y: world.road.height(s), s, d, thN: th, thM: th, v, steer: 0, t: 0,
		drifting: false, side: 0, share: 1, driftTime: 0, entry: 0, centredT: 0, driftPeak: 0,
		recovering: false, recT: 0, recBeta0: 0,
		brakeWas: false, brakeStart: 0, tapOk: false, revT: 0, slideLatch: false, driftWas: false, keyBrake: 0,
		bar, pending: 0, earned: 0, burning: false, power: 0, kickT: 0, lastGoodEnd: -1e9, nearT: 0, lastNear: -1e9, gain: 0, bend: 0,
		cornerV: null, contact: false, scraping: false, hits: 0, lastContact: -1e9, wallT: 0, wallLimit: Infinity, wallSlowing: false, pathRate: 0, accel: 0, grade: 0, surface: 'asphalt', grip: 1, resetT: 0, resetWas: false,
		events: [],
	};
	const sf = world.surf.sample(s, d, x, z); // so a car that has not moved yet still reports where it stands
	c.surface = sf.name; c.grip = sf.grip; c.grade = world.road.grade(s);
	return c;
}

// The grip limit on yaw rate: sharp at low speed, calmer at high speed
const yawLimit = (P, av, aLs) => min(av/P.rMin, aLs/max(av, .1));

export function nitroGainRate(P, betaDeg, v, bend) {
	const q = min(P.qCap, clamp((abs(betaDeg) - 10)/20, 0, 9)*clamp(v/27.78, .6, 1.6));
	return P.nitroGain*q*bend;
}

function endDrift(c, P, clean) {
	if (!c.drifting) return;
	c.drifting = false;
	const beta = wrapAngle(c.thN - c.thM);
	c.recovering = true; c.recT = 0; c.recBeta0 = beta;
	// the drift is judged by what it earned; the bar takes only what fits
	if (clean) {
		const good = c.driftTime >= .6 && c.earned >= .08;
		c.bar = min(1, c.bar + c.earned);
		if (good) { c.lastGoodEnd = c.t; c.events.push({ type: 'goodDrift', gain: c.earned }); }
	} else if (c.earned > 0) c.events.push({ type: 'driftLost', gain: c.earned });
	c.pending = 0; c.earned = 0;
}

// hit by a weapon: the car keeps this share of its speed, and a drift or a burn is over. It stays pointing where it was
export function strike(c, P, keep) {
	endDrift(c, P, false);
	c.v *= keep; c.burning = false; c.kickT = 0;
}

function placeOnRoad(c, world, s, v) {
	const [x, , z] = world.road.at(s, 0), th = world.road.heading(s);
	Object.assign(c, { x, z, s, d: 0, thN: th, thM: th, v, drifting: false, recovering: false, pending: 0, earned: 0, steer: 0 });
}

// input: { throttle 0..1, brake 0..1, steer -1..1 (right positive), analog: bool, drift, nitro, reset, slide, corner }
// corner: hold for corner speed, a safe speed for the coming bend. It only slows the car and caps the engine
// slide is the keyboard S key: it drifts or brakes, and which one depends on speed, so it is decided here
export function stepCar(c, input, dt, P, world) {
	const { road, surf } = world;
	c.t += dt;
	const T = clamp(input.throttle ?? 0), B = clamp(input.brake ?? 0), driftBtn = !!input.drift, nitroBtn = !!input.nitro;

	// put back on road: about one second after R
	if (input.reset && !c.resetWas && c.resetT <= 0) c.resetT = 1;
	c.resetWas = !!input.reset;
	if (c.resetT > 0) { c.resetT -= dt; if (c.resetT <= 0) { placeOnRoad(c, world, c.s, 40*KMH); c.events.push({ type: 'reset' }); } }

	// steering: a key is all or nothing, so it ramps; a stick is used as it is
	const target = clamp(input.steer ?? 0, -1, 1);
	if (input.analog) c.steer = target;
	else { const rate = target === 0 || target*c.steer < 0 || abs(target) < abs(c.steer) ? P.steerOut : P.steerIn; c.steer += clamp(target - c.steer, -rate*dt, rate*dt); }
	const u = c.steer;

	const sf = surf.sample(c.s, c.d, c.x, c.z);
	const g = sf.grip, dirt = sf.dirt;
	c.surface = sf.name; c.grip = g;
	const aLs = P.aLat*(1 - P.dirtGripCut*clamp((1 - g)/.3)); // dirt cuts cornering grip by about 5 percent; grass more
	let v = c.v; const av = abs(v);

	// drift start: the drift button, the S key with Q or W held, or (gamepad) a quick brake tap with throttle held, while steering
	let want = false;
	const slide = !!input.slide, gas = T > .5 || nitroBtn;
	const aim = input.analog ? u : target; // a pressed key counts as steering at once, not when its ramp gets there
	const braking = B > .5;
	if (braking && !c.brakeWas) { c.brakeStart = c.t; c.tapOk = T > .5; }
	if (braking) c.tapOk &&= T > .5;
	if (!braking && c.brakeWas && c.t - c.brakeStart < P.tapMax && c.tapOk && abs(u) > .25) want = true;
	c.brakeWas = braking;
	if (driftBtn && abs(aim) > .25) want = true;
	if (slide && gas && abs(aim) > .25) want = true;
	const vMin = mix(P.driftMin, P.driftMinDirt, dirt)*KMH;
	if (want && !c.drifting && v > vMin && c.resetT <= 0) {
		c.drifting = true; c.side = sign(aim); c.share = P.shareStart; c.driftTime = 0; c.entry = c.recovering ? 1 : 0; c.centredT = 0; c.pending = 0; c.earned = 0; c.recovering = false; c.driftPeak = 0;
		c.events.push({ type: 'driftStart' });
	}
	if (c.drifting) {
		// straighten up: a released key counts at once, not when its ramp reaches the middle
		const centred = abs(aim) < .15 && !driftBtn;
		c.centredT = centred ? c.centredT + dt : 0;
		if (c.centredT >= P.endDelay || v < P.driftEnd*KMH) endDrift(c, P, true);
		if (c.drifting && slide && !gas) endDrift(c, P, true); // Q and W let go with S down: a clean end, then the brake
	}
	// S brakes whenever it is not drifting. After a drift it waits for a fresh press, or for Q and W to be let go,
	// so the car does not lurch on the way out of the drift
	if (c.driftWas && !c.drifting && slide && gas) c.slideLatch = true;
	if (!slide || !gas) c.slideLatch = false;
	c.keyBrake = slide && !c.drifting && !c.slideLatch ? 1 : 0;
	const Bf = max(B, c.keyBrake), Tq = c.keyBrake ? 0 : T; // when S brakes, it wins over Q

	// yaw
	const thR = road.heading(c.s);
	let beta = wrapAngle(c.thN - c.thM);
	let assist = 0;
	if (P.assist >= .5 && av > 3) {
		const rel = wrapAngle(c.thM - thR), sd = sign(c.d), out = sd*rel > 0;
		const edge = smoothstep(surf.roadHalf - 2.5, surf.roadHalf + .5, abs(c.d)), towardWall = sd*u;
		assist = -sd*P.assistRate*edge*(out ? 1 : .3)*(1 - smoothstep(.4, .9, towardWall))*min(1, av/8);
	}
	const gripYaw = u*yawLimit(P, av, aLs)*(v < 0 ? -1 : 1);
	const thMWas = c.thM;
	if (c.drifting) {
		c.driftTime += dt; c.entry = min(1, c.entry + dt/.1);
		// the angle grows while S or the drift button is held, and stays where it is once they are let go
		if (driftBtn || slide) c.share = min(1, c.share + (1 - P.shareStart)/max(P.shareTime, 1e-3)*dt);
		const su = clamp(c.side*u, -1, 1);
		const f = min(1, through3(P.fCounter, P.fNeutral, P.fIn, su)*(1 + P.dirtDrift*dirt));
		const pathRate = c.side*min(f*aLs/max(av, 1), av/P.rMinDrift);
		const betaT = c.side*c.share*through3(P.angleCounter, P.angleNeutral, P.angleIn, su)*DEG;
		const noseRate = pathRate + P.kBeta*(betaT - beta);
		const gripPath = beta*(1 - exp(-P.kGrip*g*dt))/dt;
		c.thM += mix(gripPath, pathRate, c.entry)*dt;
		c.thN += mix(gripYaw, noseRate, c.entry)*dt;
	} else if (c.recovering) {
		// the catch: the nose takes most of the angle back, the path only a little
		c.recT += dt;
		const want = c.recBeta0*(1 - smoothstep(0, P.exitTime, c.recT)), corr = beta - want;
		c.thN -= P.exitNose*corr; c.thM += (1 - P.exitNose)*corr;
		c.thN += (gripYaw + assist)*dt; c.thM += (gripYaw + assist)*dt;
		if (c.recT >= P.exitTime) c.recovering = false;
	} else {
		c.thN += (gripYaw + assist)*dt;
		c.thM += wrapAngle(c.thN - c.thM)*(1 - exp(-P.kGrip*g*dt));
	}
	beta = wrapAngle(c.thN - c.thM);
	const cap = P.angleCap*DEG;
	if (abs(beta) > cap) { c.thN = c.thM + sign(beta)*cap; beta = sign(beta)*cap; }
	c.thN = wrapAngle(c.thN); c.thM = wrapAngle(c.thM);
	c.pathRate = wrapAngle(c.thM - thMWas)/dt;
	if (c.drifting) c.driftPeak = max(c.driftPeak, abs(beta));

	// nitro: hold to burn, release to save, needs 10 percent to start
	if (nitroBtn && !c.burning && c.bar >= .1) {
		c.burning = true;
		if (c.t - c.lastGoodEnd <= P.kickWindow) { c.kickT = P.kickTime; c.lastGoodEnd = -1e9; c.events.push({ type: 'driftBoost' }); }
	}
	if (c.burning && (!nitroBtn || c.bar <= 0)) c.burning = false;
	if (c.burning) c.bar = max(0, c.bar - dt/P.burnTime);
	c.power += ((c.burning ? 1 : 0) - c.power)*(1 - exp(-dt/(c.burning ? .08 : .25)));

	// corner speed: the slowest of what each bend ahead allows with a share of the grip, braking for it gently
	c.cornerV = null;
	if (input.corner && v > 0) {
		let vt = Infinity;
		for (let k = 0; k <= P.cornerLook; k += 4) {
			const q = c.s + k, gk = surf.sample(q, 0, 0, 0).grip, aK = P.aLat*(1 - P.dirtGripCut*clamp((1 - gk)/.3))*P.cornerGrip;
			vt = min(vt, sqrt(aK/max(abs(road.curvature(q)), 1e-5) + 2*P.cornerBrake*k));
		}
		c.cornerV = vt;
	}
	// the engine, nitro and kick fade out as the car reaches the corner speed: it is never pushed past it
	const capped = c.cornerV === null ? 1 : clamp((c.cornerV - v)/2.5);

	// speed along the path
	const b = c.power*capped, Te = max(Tq*capped, b);
	c.grade = road.grade(c.s)*cos(c.thM - thR);
	const slope = 9.81*c.grade*P.hill;
	let a = 0;
	// after touching the outer barrier of a bend faster than the bend allows: engine and nitro stop pushing, and heavy
	// scraping slows the car to a share of the bend's grip limit, so the barrier is never quicker than driving
	if (c.wallT > 0) c.wallT -= dt;
	const walled = c.wallT > 0 && v > c.wallLimit;
	c.wallSlowing = walled;
	if (v >= 0) {
		const vc = mix(P.vTop, P.vNitroTop, b);
		if (!walled) a += Te*P.accel*max(0, 1 - (v/vc)**P.powK);
		if (!walled) a += b*P.nitroThrust*max(0, 1 - (v/P.vNitroTop)**4);
		if (c.kickT > 0) { if (!walled) a += P.kick*capped; c.kickT -= dt; }
		if (Bf > 0 && v > .3) a -= P.brake*Bf;
		// a smooth slowdown to it: the planned braking once it is above, plus a little more the further above it is
		if (c.cornerV !== null && v > c.cornerV) a -= min(P.brake*.8, P.cornerBrake*smoothstep(0, 1, v - c.cornerV) + (v - c.cornerV)*3);
	} else {
		if (Tq > 0) a += P.brake*Tq;
		if (Bf > 0 && v > -8.3) a -= 6*Bf;
	}
	a -= (walled ? 1 : 1 - Te)*(P.coastA + P.coastB*v*v)*sign(v);
	a -= sf.grass*P.grassDrag*v;
	if (c.drifting) a -= P.driftCost*abs(sin(beta))*v*mix(1, .5, dirt);
	a -= slope;
	if (walled) a = min(a, -min(P.wallSlow, (v - c.wallLimit)/dt)); // the slowdown in all, verge drag included: down to the limit, never below it
	// standing still: brakes and tyres hold the car, even on a slope; hold brake to reverse
	if (abs(v) < .3 && Tq === 0 && b < .01) {
		c.revT = Bf > .5 && T === 0 ? c.revT + dt : 0; // Q and S together hold the car still
		if (c.revT > .25) { v = max(-8.3, min(v, 0) - 6*Bf*dt); }
		else if (abs(slope) < 6) { v = 0; a = 0; }
		else v += a*dt;
	} else {
		c.revT = 0;
		const was = v; v += a*dt;
		if (was > 0 && v < 0 && Tq === 0) v = 0; // brakes stop the car, they do not reverse it
		if (was < 0 && v > 0 && Bf === 0 && Tq > 0) v = max(v, 0);
	}
	c.accel = a;

	// move
	c.x += cos(c.thM)*v*dt; c.z += sin(c.thM)*v*dt;
	let loc = road.locate(c.x, c.z, c.s);
	c.s = loc.s; c.d = loc.d;

	// barriers forgive
	const contactD = surf.barrier - HALF_WIDTH;
	c.contact = false; c.scraping = false;
	if (abs(c.d) > contactD) {
		const sd = sign(c.d), th = road.heading(c.s), tx = cos(th), tz = sin(th), nx = -sin(th)*sd, nz = cos(th)*sd;
		const vx = cos(c.thM)*v, vz = sin(c.thM)*v, vn = vx*nx + vz*nz, vt = vx*tx + vz*tz;
		const [px, , pz] = road.at(c.s, sd*(contactD - .01)); c.x = px; c.z = pz; c.d = sd*(contactD - .01);
		c.contact = true;
		if (c.drifting) endDrift(c, P, false);
		// one hit per incident: contacts less than 1 s apart count once. Sparks and sound still follow every contact
		if (c.t - c.lastContact >= 1) c.hits++;
		c.lastContact = c.t;
		// the barrier on the outside of a bend: the tightest curve bending away from it, 5 m behind to 15 m ahead
		let kOut = 0;
		for (let k = -5; k <= 15; k++) kOut = max(kOut, -sd*road.curvature(c.s + k));
		if (kOut > 1e-5) {
			const bendLimit = sqrt(aLs/kOut);
			if (c.wallT > 0 || v > P.wallTrigger*bendLimit) { const lim = P.wallGrip*bendLimit; c.wallLimit = c.wallT > 0 ? min(c.wallLimit, lim) : lim; c.wallT = P.wallTime; }
		}
		if (vn > .5) { // an impact
			const alpha = atan2(vn, abs(vt)), kept = max(.25, cos(alpha)*(1 - .25*sin(alpha)));
			const speed = abs(v)*kept, inward = (2 + 6*sin(alpha))*DEG;
			const fwd = vt >= 0 || abs(vt) < .5 && v >= 0;
			const dir = fwd ? th - sd*inward : th + PI + sd*inward;
			const slip = wrapAngle(c.thN - c.thM);
			if (v >= 0) { c.thM = dir; v = speed; } else { c.thM = wrapAngle(dir + PI); v = -speed; }
			const left = slip*(1 - sin(alpha));
			c.thN = c.thM + left;
			if (abs(left) > 2*DEG) { c.recovering = true; c.recT = 0; c.recBeta0 = left; }
			c.events.push({ type: 'hit', alpha, kept, speed: abs(v) });
		} else { // sliding along it, with sparks
			const wx = vx - nx*max(vn, 0), wz = vz - nz*max(vn, 0), w = hypot(wx, wz), left = max(0, w - P.scrape*dt);
			if (w > .1) { const dir = atan2(wz, wx); if (v >= 0) { c.thN += wrapAngle(dir - c.thM); c.thM = dir; v = left; } else { const back = wrapAngle(dir + PI); c.thN += wrapAngle(back - c.thM); c.thM = back; v = -left; } }
			c.scraping = true;
		}
		c.thN = wrapAngle(c.thN); c.thM = wrapAngle(c.thM);
	} else if (v > 150*KMH && contactD - abs(c.d) < .5) { // near miss
		c.nearT += dt;
		if (c.nearT >= .2 && c.t - c.lastNear > 2) { c.bar = min(1, c.bar + P.nearMiss); c.lastNear = c.t; c.nearT = -1e9; c.events.push({ type: 'nearMiss' }); }
	} else c.nearT = 0;
	c.v = v;

	// drift gain, held until the drift ends cleanly
	c.bend = smoothstep(1/P.bendStraight, 1/P.bendFull, abs(road.curvature(c.s)));
	c.gain = c.drifting ? nitroGainRate(P, beta/DEG, abs(v), c.bend) : 0;
	if (c.drifting) { c.earned += c.gain*dt; c.pending = min(c.earned, 1 - c.bar); }
	c.driftWas = c.drifting;

	c.y = road.height(c.s) + .04*max(0, 1 - abs(c.d)/surf.roadHalf);
	return c;
}

export const driftAngle = (c) => wrapAngle(c.thN - c.thM)/DEG;
export const speedKmh = (c) => c.v*3.6;
