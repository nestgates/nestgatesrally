// Phase 1 world: grey boxes on the real circuit, with real heights, surfaces and barriers. No scenery.
import * as T from 'three';
import * as R from '../../engine/race.js';
import { POINTS, ZONES } from '../../engine/track.js';
import { LAKE } from '../driving/surfaces.js';

const PROFILE = [[-7, 0], [0, .04], [7, 0]];
export const BARRIER_D = 9; // the barrier face, metres from the middle. Must match surfaces.js

// land: follows the road heights in the distance, dips to 4 m below zero round the lake
function landHeight(x, z) {
	let sum = 0, weight = 0;
	for (const [px, py, pz] of POINTS) { const w = 1/((px - x)**2 + (pz - z)**2 + 400); sum += py*w; weight += w; }
	const lake = R.smooth(1.35, .85, Math.hypot((x - LAKE.x)/(LAKE.width/2), (z - LAKE.z)/(LAKE.length/2)));
	return R.mix(sum/weight + 1.5, -4, lake);
}

export function buildGreyCircuit(scene) {
	const road = R.track(POINTS), L = road.length, group = new T.Group();
	// surfaces: asphalt, the red dirt of the tea fields, asphalt again
	const dirt = ZONES.find((z) => z.surface === 'dirt'), tar = R.asphalt({ width: road.width });
	group.add(road.strip(PROFILE, tar, { from: 0, to: dirt.from }));
	group.add(road.strip(PROFILE, R.asphalt({ lines: false, tint: 0xb5653a, depth: .055 }), { from: dirt.from, to: dirt.to }));
	group.add(road.strip(PROFILE, tar, { from: dirt.to, to: L }));
	// land and lake
	const land = R.land(road, { height: landHeight, color: (x, z, y) => y < -.3 ? 0x8f8770 : 0x7b8768 });
	const water = new T.Mesh(new T.PlaneGeometry(LAKE.width, LAKE.length).rotateX(-Math.PI/2), new T.MeshStandardMaterial({ color: 0x2b7f8c, transparent: true, opacity: .55, roughness: .08 }));
	water.position.set(LAKE.x, LAKE.y, LAKE.z);
	group.add(land, water);
	// barriers: grey boxes, face at 9 m, all the way round
	const barrier = new R.Parts().color(0x9c9c9c).box(0, .4, 0, 3.7, .8, .34).color(0x6d6d6d).box(0, .08, 0, 3.7, .16, .5).done();
	for (const q of [-1, 1]) group.add(R.copies(barrier, road.along(0, L - 3.9, 3.9, q*(BARRIER_D + .17))));
	// the tunnel shell, as the demo builds it: gaps let the sun in
	const tunnel = ZONES.find((z) => z.name === 'Tunnel'), wall = R.matte({ color: 0x8a8a86, side: T.DoubleSide });
	const arch = Array.from({ length: 17 }, (_, i) => [-Math.cos(i/16*Math.PI)*(BARRIER_D + .4), Math.sin(i/16*Math.PI)*7 - .1]);
	for (let s = tunnel.from; s < tunnel.to; s += 12) group.add(road.strip(arch, wall, { from: s, to: Math.min(s + 9.5, tunnel.to), step: .5, shadow: true }));
	// start line at metre 90, and a post at the start of every zone
	const line = new T.Mesh(new T.BoxGeometry(.6, .03, road.width), new T.MeshStandardMaterial({ color: 0xf0f0f0, roughness: .6 }));
	group.add(road.place(line, 90, 0, 0, .03));
	const post = new T.Mesh(new T.BoxGeometry(.3, 3, .3).translate(0, 1.5, 0), new T.MeshStandardMaterial({ color: 0xb5cc3c, roughness: .5 }));
	for (const z of ZONES) for (const q of [-1, 1]) group.add(road.place(post.clone(), z.from + .1, q*(BARRIER_D + .8)));
	scene.add(group);
	return { road, land, group };
}
