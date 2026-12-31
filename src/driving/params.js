// Every tuning number, with its slider: [value, min, max, step, label, group]. No value or range goes below zero.
export const SPEC = {
	// grip driving
	aLat: [21, 12, 30, .5, 'Cornering grip, m/s²', 'Grip'],
	rMin: [6, 3, 12, .5, 'Tightest turn at low speed, m', 'Grip'],
	kGrip: [12, 4, 25, .5, 'How fast the path follows the nose', 'Grip'],
	steerIn: [7, 2, 20, .5, 'Keyboard steer, ramp in per s', 'Grip'],
	steerOut: [10, 2, 25, .5, 'Keyboard steer, ramp out per s', 'Grip'],
	dirtGripCut: [.05, 0, .3, .01, 'Dirt cornering grip cut', 'Grip'],
	// engine
	accel: [13.5, 6, 20, .1, 'Engine pull, m/s²', 'Engine'],
	vTop: [64, 50, 75, .5, 'Top speed, m/s', 'Engine'],
	powK: [2.2, 1, 4, .1, 'Engine fade near top speed', 'Engine'],
	brake: [26, 10, 40, .5, 'Brake, m/s²', 'Engine'],
	coastA: [.4, 0, 2, .05, 'Rolling drag, m/s²', 'Engine'],
	coastB: [.0006, 0, .002, .0001, 'Air drag when coasting', 'Engine'],
	hill: [.6, 0, 1, .05, 'How much hills slow or push', 'Engine'],
	grassDrag: [.47, 0, 1.5, .01, 'Grass drag', 'Engine'],
	// drift
	driftMin: [60, 30, 90, 1, 'Drift starts above, km/h', 'Drift'],
	driftMinDirt: [45, 20, 80, 1, 'Drift starts on dirt above, km/h', 'Drift'],
	driftEnd: [40, 15, 70, 1, 'Drift ends below, km/h', 'Drift'],
	fCounter: [.45, .2, .9, .01, 'Drift path grip, full counter steer', 'Drift'],
	fNeutral: [.70, .3, .95, .01, 'Drift path grip, neutral', 'Drift'],
	fIn: [.95, .5, .99, .01, 'Drift path grip, full in', 'Drift'],
	dirtDrift: [.053, 0, .2, .001, 'Extra drift grip on dirt', 'Drift'],
	rMinDrift: [8, 4, 20, .5, 'Tightest drift at low speed, m', 'Drift'],
	angleCounter: [10, 0, 30, 1, 'Drift angle, full counter steer', 'Drift'],
	angleNeutral: [25, 10, 40, 1, 'Drift angle, neutral', 'Drift'],
	angleIn: [40, 20, 48, 1, 'Drift angle, full in', 'Drift'],
	angleCap: [50, 30, 55, 1, 'Drift angle cap', 'Drift'],
	kBeta: [4, 2, 15, .5, 'How fast the nose swings', 'Drift'],
	// the angle grows while the drift key is held and stays where it is when let go, until the player straightens up
	shareStart: [.3, .1, 1, .01, 'Drift angle share at the start of a drift', 'Drift'],
	shareTime: [.6, 0, 2, .05, 'Drift key held for full angle, s', 'Drift'],
	driftCost: [.08, 0, .3, .005, 'Drift speed cost', 'Drift'],
	exitTime: [.3, .1, .8, .01, 'Catch time, s', 'Drift'],
	exitNose: [.7, .3, 1, .01, 'Catch: share taken by the nose', 'Drift'],
	endDelay: [.08, 0, .3, .01, 'Straighten up for, s', 'Drift'],
	tapMax: [.2, .1, .4, .01, 'Brake tap shorter than, s', 'Drift'],
	// nitro
	nitroThrust: [7, 2, 15, .1, 'Nitro push, m/s²', 'Nitro'],
	vNitroTop: [79, 65, 90, .5, 'Top speed with nitro, m/s', 'Nitro'],
	burnTime: [3, 1, 6, .1, 'Full bar lasts, s', 'Nitro'],
	nitroGain: [.25, .05, .6, .01, 'Drift gain per s at 30° and 100 km/h', 'Nitro'],
	qCap: [1.3, .5, 2, .05, 'Gain cap', 'Nitro'],
	bendStraight: [250, 120, 600, 10, 'No gain on bends wider than, m', 'Nitro'],
	bendFull: [110, 30, 250, 5, 'Full gain on bends tighter than, m', 'Nitro'],
	kick: [6, 0, 15, .5, 'Drift release kick, m/s²', 'Nitro'],
	kickTime: [.6, .1, 1.5, .05, 'Drift release kick lasts, s', 'Nitro'],
	kickWindow: [.5, .1, 1.5, .05, 'Fire within, s, of a good drift', 'Nitro'],
	nearMiss: [.03, 0, .1, .005, 'Barrier near miss bonus', 'Nitro'],
	// help
	// corner speed (keyboard A, gamepad left bumper, automatic on touch): slows to a safe speed for the coming bend
	cornerGrip: [.7, .4, 1, .01, 'Corner speed plans with this share of the grip', 'Help'],
	cornerLook: [160, 40, 300, 10, 'Corner speed looks ahead, m', 'Help'],
	cornerBrake: [14, 3, 20, .5, 'Corner speed plans its braking, m/s²', 'Help'],
	assist: [1, 0, 1, 1, 'Steering help, 1 on 0 off', 'Help'],
	assistRate: [.35, 0, 1, .01, 'Steering help strength', 'Help'],
	scrape: [2, 0, 8, .1, 'Scraping a barrier, m/s²', 'Help'],
	// the outer barrier of a bend never carries the car faster than the bend can be driven
	wallTrigger: [1, .5, 1.5, .05, 'Outer barrier slows the car above, share of the bend grip limit', 'Help'],
	wallGrip: [.5, .3, 1.2, .01, 'Outer barrier slows the car to, share of the bend grip limit', 'Help'],
	wallTime: [1, 0, 2, .05, 'Outer barrier slowdown lasts after contact, s', 'Help'],
	wallSlow: [45, 5, 90, 1, 'Outer barrier slowdown, m/s²', 'Help'],
	// camera, for show only
	camDist: [6.4, 3, 12, .1, 'Camera distance, m', 'Camera'],
	camHeight: [1.9, .8, 4, .05, 'Camera height, m', 'Camera'],
	camNitro: [1, 0, 3, .05, 'Camera pulls back with nitro, m', 'Camera'],
	fov: [58, 40, 80, 1, 'Field of view', 'Camera'],
	fovNitro: [10, 0, 25, 1, 'Wider view with nitro', 'Camera'],
};

export const defaults = () => Object.fromEntries(Object.entries(SPEC).map(([k, v]) => [k, v[0]]));
