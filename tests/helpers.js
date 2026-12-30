import { pathRoad } from '../src/driving/trackModel.js';
import { makeSurfaces } from '../src/driving/surfaces.js';
import { createCar, stepCar } from '../src/driving/carModel.js';
import { defaults } from '../src/driving/params.js';

export const DT = 1/120, KMH = 1/3.6, DEG = Math.PI/180;
export const params = (more = {}) => ({ ...defaults(), assist: 0, ...more }); // tests drive without steering help unless they say so

export function testWorld(segments, { grip = 1, surface = 'asphalt', barrier = 9, roadHalf = 7, grade = 0, water = null } = {}) {
	const road = pathRoad(segments, { grade });
	const surf = makeSurfaces(road, { zones: [{ name: 'Test', from: 0, to: road.length, surface, grip }], barrier, roadHalf, water });
	return { road, surf };
}
export const straightWorld = (len = 9000, o) => testWorld([{ len }], o);
// an open field: no barrier, no grass, for spinning tests
export const fieldWorld = (o = {}) => testWorld([{ len: 20000 }], { barrier: 1e9, roadHalf: 1e9, ...o });

export function run(c, world, P, seconds, input, each) {
	const n = Math.round(seconds/DT);
	for (let i = 0; i < n; i++) {
		const inp = typeof input === 'function' ? input(c, i*DT) : input;
		stepCar(c, inp, DT, P, world);
		if (each?.(c, i*DT) === false) break;
	}
	return c;
}
export { createCar, stepCar };
