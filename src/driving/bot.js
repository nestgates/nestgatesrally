// A simple driver for tests and ?auto=1: looks ahead along the line, picks a speed from the bends
import { wrapAngle, clamp } from './trackModel.js';

const { abs, sqrt, sin, atan2, min, max, cos } = Math;

// options: { line: metres right of the middle, path: a racing line to follow instead (offset(s), curvature(s)),
// speed: fixed target m/s, drift: (car, ahead) => bool, grip: lateral m/s² to plan with }
export function createBot(world, P, options = {}) {
	const { road } = world;
	return (c) => {
		const look = 6 + abs(c.v)*.35, [tx, , tz] = road.at(c.s + look, options.path ? options.path.offset(c.s + look) : options.line ?? 0);
		const err = wrapAngle(atan2(tz - c.z, tx - c.x) - c.thM), dist = Math.hypot(tx - c.x, tz - c.z);
		const kappa = 2*sin(err)/max(dist, 1); // pure pursuit: the curvature that reaches the point
		const av = max(abs(c.v), 1);
		let target = options.speed;
		if (target === undefined) { // the slowest bend in the next stretch, braking from it
			const grip = options.grip ?? P.aLat*.85;
			target = P.vNitroTop;
			for (let k = 0; k < 160; k += 4) {
				const r = 1/max(abs((options.path ?? road).curvature(c.s + k)), 1e-4);
				target = min(target, sqrt(sqrt(grip*r)**2 + 2*P.brake*.6*k));
			}
		}
		const input = { analog: true, throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
		const gap = target - c.v;
		if (gap > .5) input.throttle = clamp(gap/3); else if (gap < -1.5) input.brake = clamp(-gap/6);
		if (c.drifting) {
			const aLs = P.aLat, f = c.side*kappa*av*av/aLs; // which grip share the line needs
			const fN = P.fNeutral, su = f >= fN ? (f - fN)/(P.fIn - fN) : (f - fN)/(fN - P.fCounter);
			if (su < -.95 && c.driftTime > .5) { input.steer = 0; input.drift = false; } // the line wants less than full counter steer: straighten up
			else { input.steer = c.side*clamp(su, -1, 1); if (abs(input.steer) < .2) input.steer = c.side*.2; input.drift = true; }
		} else {
			const w = kappa*av, lim = min(av/P.rMin, P.aLat/av);
			input.steer = clamp(w/lim, -1, 1);
			if (options.drift?.(c, kappa)) input.drift = true;
		}
		if (options.nitro?.(c)) input.nitro = true;
		return input;
	};
}
