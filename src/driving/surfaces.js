// What the tyres stand on: zone grip with fades, grass beyond the road, the water patch, and the barrier line
import { clamp, smoothstep, mix } from './trackModel.js';

const GRASS_GRIP = .55;

// zones: [{ name, from, to, surface, grip }]. water: { x, z, width, length, y } or null
export function makeSurfaces(road, { zones, water = null, fade = 8, roadHalf = 7, barrier = 9, grassFrom = .3, grassOver = .8 } = {}) {
	zones ??= [{ name: 'Road', from: 0, to: road.length, surface: 'asphalt', grip: 1 }];
	const L = road.length;
	const zoneAt = (s) => zones.find((z) => s >= z.from && s < z.to) ?? zones[zones.length - 1];
	const zoneGrip = (s) => {
		s = road.wrapS(s);
		const z = zoneAt(s), i = zones.indexOf(z), h = fade/2;
		if (s - z.from < h) { // near the start of this zone: blend with the one before
			const prev = zones[(i - 1 + zones.length) % zones.length];
			if (road.closed || i > 0) return mix(prev.grip, z.grip, smoothstep(z.from - h, z.from + h, s));
		}
		if (z.to - s < h) {
			const next = zones[(i + 1) % zones.length];
			if (road.closed || i < zones.length - 1) return mix(z.grip, next.grip, smoothstep(z.to - h, z.to + h, s));
		}
		return z.grip;
	};
	const isWet = (x, z, s) => !!water && Math.abs(x - water.x) < water.width/2 && Math.abs(z - water.z) < water.length/2 && road.height(s) < water.y;
	return {
		zones, roadHalf, barrier, water,
		zoneAt,
		// grip: 1 asphalt, .7 dirt, .55 grass. dirt: 0 to 1, how much dirt handling applies. grass: 0 to 1
		sample(s, d, x, z) {
			const zg = zoneGrip(s), grass = smoothstep(roadHalf + grassFrom, roadHalf + grassFrom + grassOver, Math.abs(d)), wet = isWet(x, z, s);
			const dirt = clamp((1 - zg)/.3)*(1 - grass);
			const grip = mix(zg, GRASS_GRIP, grass)*(wet ? .9 : 1);
			const name = wet ? 'water' : grass > .5 ? 'grass' : dirt > .5 ? 'dirt' : 'asphalt';
			return { grip, dirt, grass, wet, name };
		},
	};
}

// The Thousand Hills water patch, from the tested placement in engine/track.js
export const LAKE = { x: -115, z: 255, width: 150, length: 90, y: -.05 };
