// Thousand Hills for the driving code: the road, its surfaces and its barrier line
import { POINTS, ZONES } from '../../engine/track.js';
import { roadFromPoints } from './trackModel.js';
import { makeSurfaces, LAKE } from './surfaces.js';

export const START_METRE = 90;

export function thousandHills() {
	const road = roadFromPoints(POINTS);
	const surf = makeSurfaces(road, { zones: ZONES, water: LAKE });
	return { road, surf };
}
