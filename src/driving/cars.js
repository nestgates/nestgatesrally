// The cars a player can choose, all free. The Hatch is the approved car: every number untouched. The others change a few
// numbers by a few percent, each paying for what it gains, so no car is simply the best (tests/cars.test.js measures it).
// keep: how the car takes a hit, added to the share of speed it keeps.
export const CARS = [
	{ id: 'hatch', name: 'Hatch', about: 'The all rounder. Does everything well.', tune: {} },
	{ id: 'gt', name: 'GT', about: 'Highest top speed, slower out of bends.', tune: { vTop: 1.04, vNitroTop: 1.03, accel: .95 } },
	{ id: 'muscle', name: 'Muscle', about: 'Pulls hardest, and slides more.', tune: { accel: 1.1, nitroThrust: 1.05, aLat: .98 } },
	{ id: 'city', name: 'City', about: 'Grips best in bends, lower top speed.', tune: { aLat: 1.035, vTop: .965, vNitroTop: .975 } },
	{ id: 'suv', name: 'SUV', about: 'At home on dirt and grass, takes hits better.', tune: { dirtGripCut: .6, grassDrag: .5, aLat: .985, vTop: .99 }, keep: .1 },
	{ id: 'pickup', name: 'Pickup', about: 'Heavy. Loses least when it is hit.', tune: { accel: .97, vNitroTop: 1.01 }, keep: .2 },
];
export const carById = (id) => CARS.find((c) => c.id === id) ?? CARS[0];

// the tuning for one car. It follows the live sliders: each changed number is worked out from the shared one when read
export function carTuning(P, id) {
	const { tune } = carById(id), keys = Object.keys(tune);
	if (!keys.length) return P;
	const q = Object.create(P);
	for (const k of keys) Object.defineProperty(q, k, { enumerable: true, get: () => P[k]*tune[k] });
	return q;
}
