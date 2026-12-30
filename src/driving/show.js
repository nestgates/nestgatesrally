// For show only: body lean, dive, squat and wheel angles from the car state. Never fed back into the handling.
import { clamp, wrapAngle } from './trackModel.js';

const { abs, atan, min, exp } = Math;
const GEARS = [0, 45, 80, 115, 150, 190, 1e9]; // km/h where each gear ends

export function createShow() {
	return { roll: 0, rollV: 0, pitch: 0, pitchV: 0, steerShow: 0, spin: 0, gear: 1, rpm: 0 };
}

// frameDt: seconds since the last picture; c: the car state (already interpolated is fine)
export function updateShow(q, c, frameDt, road) {
	const dt = min(frameDt, .05);
	// springs: body roll from sideways pull, pitch from speeding up and braking
	const lateral = c.v*c.pathRate, along = c.accel;
	const rollTarget = clamp(-lateral*.0035, -.07, .07), pitchTarget = clamp(-along*.0028, -.045, .035);
	for (const [k, kv, target] of [['roll', 'rollV', rollTarget], ['pitch', 'pitchV', pitchTarget]]) {
		const w = 9, z = .55, a = w*w*(target - q[k]) - 2*z*w*q[kv];
		q[kv] += a*dt; q[k] += q[kv]*dt;
	}
	// front wheels: the steering in grip, pointing along the path in a drift (counter steer)
	const beta = wrapAngle(c.thN - c.thM);
	const want = c.drifting || c.recovering ? clamp(-beta, -.6, .6) : c.steer*.5/(1 + abs(c.v)*.02);
	q.steerShow += (want - q.steerShow)*(1 - exp(-dt*14));
	// the road slope along the nose
	const g = road.grade(c.s)*Math.cos(c.thN - road.heading(c.s));
	q.slope = atan(g);
	// automatic gears, for display and sound
	const kmh = abs(c.v)*3.6;
	q.gear = GEARS.findIndex((e) => kmh < e);
	const lo = GEARS[q.gear - 1], hi = min(GEARS[q.gear], 260);
	q.rpm = clamp(.3 + .7*(kmh - lo)/(hi - lo));
	return q;
}
