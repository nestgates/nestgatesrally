// The cameras, chosen with C (gamepad Y): chase (follows smoothly, looks a little into the drift, pulls back and widens
// with nitro), close behind (lower and nearer), bonnet (on the car, looking down the road).
import { wrapAngle } from '../driving/trackModel.js';

const { cos, sin, exp, max } = Math;
export const CAMERAS = ['chase', 'close', 'bonnet'];
export const CAMERA_NAMES = { chase: 'Chase camera', close: 'Close camera', bonnet: 'Bonnet camera' };

// barrier: the barrier face, metres from the middle; the camera stays 0.7 m inside it (the tunnel wall is just beyond)
export function chaseCamera(camera, road, { barrier = 9 } = {}) {
	const INSIDE = barrier - .7;
	let look = null, fov = null, back = 0, mode = 'chase';
	return {
		get mode() { return mode; },
		set mode(m) { if (CAMERAS.includes(m)) { mode = m; look = null; } },
		// c: interpolated car state; P: tuning; dt: seconds since the last picture
		update(c, P, dt, snap = false) {
			const beta = wrapAngle(c.thN - c.thM), bonnet = mode === 'bonnet';
			const want = bonnet ? c.thN : c.thM + beta*.35;
			if (look === null || snap) { look = want; fov = P.fov; back = 0; }
			look += wrapAngle(want - look)*(1 - exp(-dt*(bonnet ? 30 : mode === 'close' ? 6.5 : 5)));
			back += (c.power - back)*(1 - exp(-dt*4));
			const dx = cos(look), dz = sin(look);
			let wide = (camera.aspect < 1 ? 78 : P.fov) + P.fovNitro*back;
			if (bonnet) {
				// a little behind the front of the bonnet, above it: the bonnet edge shows at the bottom
				camera.position.set(c.x + dx*1.25, c.y + 1.1, c.z + dz*1.25);
				camera.lookAt(c.x + dx*20, c.y + .85, c.z + dz*20);
				wide = (camera.aspect < 1 ? 82 : P.fov + 6) + P.fovNitro*back;
			} else {
				const close = mode === 'close', dist = (close ? P.camDist*.62 : P.camDist) + P.camNitro*back*(close ? .6 : 1);
				let x = c.x - dx*dist, z = c.z - dz*dist, y = c.y + (close ? P.camHeight*.72 : P.camHeight) + .2*back;
				// never outside the barriers (so never inside a wall, the tunnel or a hill), never under the road
				const behind = road.locate(x, z, c.s - dist);
				if (Math.abs(behind.d) > INSIDE) { const p = road.at(behind.s, Math.sign(behind.d)*INSIDE); x = p[0]; z = p[2]; }
				y = max(y, road.height(behind.s) + .8);
				camera.position.set(x, y, z);
				camera.lookAt(c.x + dx*4, c.y + (close ? .85 : .95), c.z + dz*4);
			}
			fov += (wide - fov)*(1 - exp(-dt*6));
			if (snap) fov = wide;
			camera.fov = fov; camera.updateProjectionMatrix();
		},
	};
}
