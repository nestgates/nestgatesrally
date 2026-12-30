// The player car for Phase 1: the hatch body from car.js in plain grey, with two flames on its pipes
import * as R from '../../engine/race.js';
import { car as buildCar } from '../../engine/car.js';

export function buildPlayerCar(race, { detail = .035 } = {}) {
	const car = buildCar({ body: 'hatch', color: 0xd4d4d4, roof: 0x2b2b2b, rims: 0x8c8c8c, calipers: 0x7a7a7a, wing: true, detail });
	race.add(car); // the player first: it gets reflections and makes waves
	// the player's flames are made before any other flame, so they get the heat haze
	const flames = car.pipes.map((p) => { const f = R.flame(); f.position.set(...p); car.add(f); return f; });
	return { car, flames };
}
