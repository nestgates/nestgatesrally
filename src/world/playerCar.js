// The player's car. By default the hatch from car.js in NEST Gates colours: off white paint, near black roof, one lime stripe over
// the bonnet and the roof, the NEST Gates emblem on both doors (car.js writes it the right way round on each side; the
// emblem carries the name, so the name is not written again), lime calipers, the rear wing with nestgates.site on top,
// where the chase camera sees it. The paint reflects a still picture of the circuit, taken once at load.
import * as T from 'three';
import * as R from '../../engine/race.js';
import { car as buildCar } from '../../engine/car.js';

const LIME = '#b5cc3c', STRIPE = [.2, .36]; // the stripe: metres to the right of the middle

function livery(logo) {
	return (g, view) => {
		if (view === 'top') { g.fillStyle = LIME; g.fillRect(-2.4, STRIPE[0], 4.8, STRIPE[1] - STRIPE[0]); return; } // the bonnet and boot part of the stripe
		const d = g.door;
		if (logo) g.write(logo, d.x - d.width*.04, d.y + d.height*.08, d.height*1.25, d.width*.62);
		g.fillStyle = LIME; g.fillRect(d.x - d.width*.34, d.y - d.height*.62, d.width*.6, .028);
	};
}

// The hatch's roof is glass in car.js, and the livery is not drawn on glass, so the stripe goes on there as a thin
// painted strip that follows the roof's top: in slices along the car, the highest points where the top faces up
function roofStripe(car, right) {
	const g = car.skin.geometry, p = g.attributes.position, tag = g.attributes.tag, nor = g.attributes.normal;
	g.computeBoundingBox();
	const b = g.boundingBox, N = 110, cols = 4, dx = (b.max.x - b.min.x)/N, z0 = right*STRIPE[0], z1 = right*STRIPE[1];
	const zs = Array.from({ length: cols }, (_, j) => z0 + (z1 - z0)*j/(cols - 1));
	const top = new Float32Array(N*cols).fill(-9), roof = new Uint8Array(N*cols);
	for (let i = 0; i < p.count; i++) {
		const z = p.getZ(i), x = p.getX(i), y = p.getY(i), bin = Math.min(N - 1, Math.floor((x - b.min.x)/dx));
		for (let j = 0; j < cols; j++) {
			if (Math.abs(z - zs[j]) > .035) continue;
			const k = bin*cols + j;
			if (y > top[k]) { top[k] = y; roof[k] = tag.getX(i) > 0 && nor.getY(i) > .84 ? 1 : 0; }
		}
	}
	const ok = (i) => i >= 0 && i < N && [...Array(cols).keys()].every((j) => roof[i*cols + j]);
	const pos = [], idx = [];
	for (let i = 1; i < N - 1; i++) {
		if (!ok(i)) continue;
		const base = pos.length/3;
		for (let j = 0; j < cols; j++) {
			const y = (top[(i - 1)*cols + j]*.25 + top[i*cols + j]*.5 + top[(i + 1)*cols + j]*.25) + .006;
			pos.push(b.min.x + (i + .5)*dx, y, zs[j]);
		}
		if (ok(i - 1) && i > 1) for (let j = 0; j < cols - 1; j++) { const a = base - cols + j, c = base + j; idx.push(a, c, a + 1, a + 1, c, c + 1); }
	}
	if (!idx.length) return null;
	const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
	const m = new T.Mesh(geo, new T.MeshPhysicalMaterial({ color: LIME, roughness: .32, clearcoat: 1, clearcoatRoughness: .04, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
	car.add(m); return m;
}

// the wing's top, as text the camera reads from behind
function wingPlate(car, art) {
	const wing = car.children[car.children.length - 1]; wing.geometry.computeBoundingBox();
	const b = wing.geometry.boundingBox, c = document.createElement('canvas'); c.width = 1024; c.height = 240;
	const g = c.getContext('2d'); g.fillStyle = '#101012'; g.fillRect(0, 0, 1024, 240);
	g.font = '800 150px Montserrat, "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
	const w = g.measureText(art?.site ?? 'nestgates.site').width, k = Math.min(1, 960/w); g.save(); g.translate(512, 124); g.scale(k, k);
	g.fillStyle = '#f0f0f0'; g.fillText('nestgates', -g.measureText('.site').width/2, 0); g.fillStyle = LIME; g.fillText('.site', g.measureText('nestgates').width/2, 0); g.restore();
	const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
	const width = (b.max.z - b.min.z)*.94, depth = (b.max.x - b.min.x)*.86;
	const geo = new T.PlaneGeometry(width, depth).rotateX(-Math.PI/2).rotateY(-Math.PI/2).rotateZ(.12); // reads left to right from behind, top toward the nose
	const plate = new T.Mesh(geo, new T.MeshStandardMaterial({ map: t, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }));
	plate.position.set((b.min.x + b.max.x)/2, b.max.y + .002, 0);
	car.add(plate);
}

// How each car to choose looks. The Hatch is the NEST Gates car; the others keep the lime stripe and the logo on the doors
const DARK = { rims: 0xb9bcc2, calipers: 0xb5cc3c, logo: 'nWave' };
const LOOKS = {
	hatch: { color: 0xf2f1ec, roof: 0x121214, rims: 0x2b2b2b, calipers: 0xb5cc3c, wing: true, logo: 'emblem' },
	gt: { color: 0x55545a, roof: 0x121214, ...DARK },
	muscle: { color: 0x1f1f22, roof: 0x121214, ...DARK },
	city: { color: 0xe0ab45, roof: 0x1a1a1a, rims: 0xf0f0f0, calipers: 0x2b2b2b, logo: 'emblem' },
	suv: { color: 0xb7a88c, roof: 0x1a1a1a, rims: 0x2b2b2b, calipers: 0xb5cc3c, logo: 'emblem' },
	pickup: { color: 0x6e2f2c, roof: 0x1a1a1a, ...DARK },
};

function buildBody(id, { detail, logos }) {
	// little metal in the paint, so the circuit's reflection gives the body shape without turning it grey
	const { logo, ...look } = LOOKS[id] ?? LOOKS.hatch;
	const car = buildCar({ body: id, ...look, livery: livery(logos?.[logo]), detail, finish: { metalness: .12, roughness: .3 } });
	if (look.wing) wingPlate(car);
	roofStripe(car, 1);
	return car;
}

// The player's car: one place in the race that holds whichever body was chosen. A body is built when it is first chosen
// and kept. The holder is added first: it gets the reflections, and its two flames keep the heat haze.
export function buildPlayerCar(race, { detail = .035, logos = null, id = 'hatch' } = {}) {
	const holder = new T.Group(), bodies = {}; let current = null, env = null;
	const flames = [0, 1].map(() => { const f = R.flame(); holder.add(f); return f; });
	const place = (body) => {
		if (current) current.visible = false;
		current = body; body.visible = true; body.pipes.forEach((p, i) => flames[i].position.set(...p));
		Object.assign(holder, { wheels: body.wheels, pipes: body.pipes, skin: body.skin, roll: body.roll });
	};
	holder.add(bodies[id] = buildBody(id, { detail, logos })); place(bodies[id]); race.add(holder);
	return {
		car: holder, flames,
		get id() { return Object.keys(bodies).find((k) => bodies[k] === current); },
		get body() { return current; },
		get env() { return env; }, set env(e) { env = e; }, // what the paint reflects, for bodies built later
		use(next) {
			if (!LOOKS[next]) next = 'hatch';
			if (!bodies[next]) { const body = bodies[next] = buildBody(next, { detail, logos }); race.add(body); holder.add(body); if (env) reflectStill(body, env); }
			place(bodies[next]);
		},
	};
}

// A still picture of the circuit all round one place, blurred for shiny paint: the cars reflect hills, trees, sky
// and barriers without the cost of live reflections. Taken once, with the cars hidden
export function circuitReflections(renderer, scene, cars, at, size = 128) {
	const rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType }), cam = new T.CubeCamera(.5, 1200, rt);
	cam.position.set(...at); cam.updateMatrixWorld(true);
	const was = cars.map((c) => c.visible); for (const c of cars) c.visible = false;
	const target = renderer.getRenderTarget(); cam.update(renderer, scene); renderer.setRenderTarget(target);
	cars.forEach((c, i) => { c.visible = was[i]; });
	const pm = new T.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose();
	for (const c of cars) reflectStill(c, env);
	return env;
}
// the circuit is darker below the horizon than open sky, so the light the paint gets from all round (not its
// reflections) is lifted back to what the soft sky gave: the white stays white
export function reflectStill(car, env) {
	const m = car.skin?.material; if (!m) return;
	const old = m.onBeforeCompile, key = m.customProgramCacheKey();
	m.onBeforeCompile = (s, r) => { old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n\tiblIrradiance *= 1.7;'); };
	m.customProgramCacheKey = () => key + ' still';
	m.envMap = env; m.envMapIntensity = .85; m.needsUpdate = true;
}
