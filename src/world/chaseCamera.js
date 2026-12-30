// Chase camera: follows smoothly, looks a little into the drift, pulls back and widens with nitro
import { wrapAngle } from '../driving/trackModel.js';

const { cos, sin, exp, max } = Math;
const INSIDE = 8.3; // metres from the middle: the barrier face is at 9 and the tunnel wall just beyond it

export function chaseCamera(camera, road) {
	let look = null, fov = null, back = 0;
	return {
		// c: interpolated car state; P: tuning; dt: seconds since the last picture
		update(c, P, dt, snap = false) {
			const beta = wrapAngle(c.thN - c.thM), want = c.thM + beta*.35;
			if (look === null || snap) { look = want; fov = P.fov; back = 0; }
			look += wrapAngle(want - look)*(1 - exp(-dt*5));
			back += (c.power - back)*(1 - exp(-dt*4));
			const dist = P.camDist + P.camNitro*back, dx = cos(look), dz = sin(look);
			let x = c.x - dx*dist, z = c.z - dz*dist, y = c.y + P.camHeight + .2*back;
			// never outside the barriers (so never inside a wall, the tunnel or a hill), never under the road
			const behind = road.locate(x, z, c.s - dist);
			if (Math.abs(behind.d) > INSIDE) { const p = road.at(behind.s, Math.sign(behind.d)*INSIDE); x = p[0]; z = p[2]; }
			y = max(y, road.height(behind.s) + .8);
			camera.position.set(x, y, z);
			camera.lookAt(c.x + dx*4, c.y + .95, c.z + dz*4);
			const wide = (camera.aspect < 1 ? 78 : P.fov) + P.fovNitro*back;
			fov += (wide - fov)*(1 - exp(-dt*6));
			if (snap) fov = wide;
			camera.fov = fov; camera.updateProjectionMatrix();
		},
	};
}
