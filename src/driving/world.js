// Thousand Hills for the driving code: the road, its surfaces and its barrier line
import { POINTS, ZONES } from '../../engine/track.js';
import { roadFromPoints } from './trackModel.js';
import { makeSurfaces } from './surfaces.js';

export const START_METRE = 90;
// The road width, edge to edge, in metres: the one number everything beside the road is measured from.
// In the browser ?width=28 compares other widths. The barrier face stands VERGE metres beyond each edge
export const ROAD_WIDTH = 24, VERGE = 2, LANES = 4;
export const layout = (width = ROAD_WIDTH) => ({ width, half: width/2, barrier: width/2 + VERGE, lanes: LANES, lane: width/LANES });

export function thousandHills({ width = ROAD_WIDTH } = {}) {
	const road = roadFromPoints(POINTS, { width }), L = layout(width);
	const surf = makeSurfaces(road, { zones: ZONES, roadHalf: L.half, barrier: L.barrier });
	return { road, surf, layout: L };
}
