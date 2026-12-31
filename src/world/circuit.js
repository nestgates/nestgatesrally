// Thousand Hills, dressed: road surfaces, terraced land, the lake, printed barriers, corner arrows, kerbs, the start arch
// and the tunnel. Scenery (houses, trees, tea, crowd, flags, billboards) is in scenery.js.
// Nothing here changes the driving: the barrier face stays at 9 m, as in src/driving/surfaces.js.
import * as T from 'three';
import * as R from '../../engine/race.js';
import { POINTS, ZONES } from '../../engine/track.js';
import { LAKE } from '../driving/surfaces.js';
import { INK } from './brandArt.js';
import { racingLine } from '../race/racingLine.js';

export const BARRIER_D = 9; // the barrier face, metres from the middle. Must match surfaces.js
export const PANEL = { length: 3.84, height: .96, gap: .06 }; // printed faces are 4 by 1
const PROFILE = [[-7, 0], [0, .04], [7, 0]];
const TUNNEL = ZONES.find((z) => z.name === 'Tunnel');
const { sin, cos, abs, PI, hypot, max, min, floor, atan2 } = Math;
const zoneOf = (s) => ZONES.find((z) => s >= z.from && s < z.to) ?? ZONES[0];

// bends tight enough for corner arrows and braking boards: found from the curvature, so they follow the track file
export function findBends(road, { tight = 1/62, step = 2 } = {}) {
	const out = []; let cur = null;
	for (let s = 0; s < road.length; s += step) {
		const k = road.curvature(s);
		if (abs(k) > tight) { cur ??= { from: s, sign: Math.sign(k), radius: 1e9, apex: s }; if (1/abs(k) < cur.radius) { cur.radius = 1/abs(k); cur.apex = s; } }
		else if (cur) { cur.to = s; out.push(cur); cur = null; }
	}
	return out; // sign 1: the road turns right, so the outside is on the left
}

// distance from a point to the middle of the road, brute force over samples every 4 m (fast enough for a few
// hundred thousand calls at load)
export function distanceField(road) {
	const n = floor(road.length/4), X = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n);
	for (let i = 0; i < n; i++) { const p = road.at(i*4, 0); X[i] = p.x; Z[i] = p.z; S[i] = i*4; }
	return (x, z) => { let best = 1e12, bs = 0; for (let i = 0; i < n; i++) { const dx = X[i] - x, dz = Z[i] - z, q = dx*dx + dz*dz; if (q < best) { best = q; bs = S[i]; } } return { dist: Math.sqrt(best), s: bs }; };
}

// the hills: rounded, terraced, rising away from the road; low round the lake; a ridge over the tunnel
function makeHeight(road, near) {
	const base = (x, z) => { let sum = 0, w = 0; for (const [px, py, pz] of POINTS) { const k = 1/((px - x)**2 + (pz - z)**2 + 400); sum += py*k; w += k; } return sum/w + 1.5; };
	const lakeK = (x, z) => R.smooth(1.35, .85, hypot((x - LAKE.x)/(LAKE.width/2), (z - LAKE.z)/(LAKE.length/2)));
	const tunnelMid = road.at((TUNNEL.from + TUNNEL.to)/2, 0);
	const terrace = (h, step = 2.6) => { const t = h/step, f = t - floor(t); return (floor(t) + R.smooth(.62, 1, f))*step; };
	const fn = (x, z) => {
		const { dist } = near(x, z), r = hypot(x, z);
		const rise = R.smooth(14, 120, dist);
		let hill = 13*sin(x*.017 + 1)*sin(z*.014) + 6*sin(x*.043 + 2)*cos(z*.037) + 3*sin(x*.11 + z*.07) + 10;
		hill = max(0, hill)*rise + 70*R.smooth(330, 1100, r)*(.65 + .35*sin(atan2(z, x)*5 + 1.3));
		hill += 16*R.smooth(12, 40, dist)*Math.exp(-((x - tunnelMid.x)**2 + (z - tunnelMid.z)**2)/(85*85)); // the ridge the tunnel goes through
		const h = base(x, z) + terrace(hill);
		return R.mix(h, -4, lakeK(x, z));
	};
	return fn;
}
// colours: green shelves, red earth on the steps between them, sand at the lake, red earth near the tea fields
function makeColor(height, near) {
	const shelf = [new T.Color(0x4a7a2c), new T.Color(0x56843a), new T.Color(0x628c3e), new T.Color(0x41712c)], riser = new T.Color(0x8e4a2b), sand = new T.Color(0xc2a878), wetSand = new T.Color(0x7a6448), mud = new T.Color(0x4a3e30), tmp = new T.Color();
	const atLake = (x, z) => hypot((x - LAKE.x)/(LAKE.width/2), (z - LAKE.z)/(LAKE.length/2)) < 1.6;
	return (x, z, y) => {
		// the shore: dark mud under the water, a wet band at the waterline, pale dry sand above it fading into the grass
		if (y < -.9) return mud.getHex();
		if (y < .25) return tmp.copy(mud).lerp(wetSand, R.smooth(-.9, .1, y)).getHex();
		const e = 1.2, slope = hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e))/(2*e);
		const band = floor(y/2.6), pick = shelf[((band % 4) + 4) % 4];
		tmp.copy(pick).lerp(riser, R.smooth(.35, .9, slope)*.85);
		const { s, dist } = near(x, z), zone = zoneOf(s).name;
		if (zone === 'Tea fields' && dist < 30) tmp.lerp(riser, .25*(1 - R.smooth(16, 30, dist)));
		if (atLake(x, z) && y < 3.4) tmp.lerp(y < .7 ? tmp.clone().copy(wetSand).lerp(sand, R.smooth(.25, .7, y)) : sand, 1 - R.smooth(2, 3.4, y));
		return tmp.getHex();
	};
}

// the engine's matte material multiplies by vertex colours: plain geometries get white ones
export const white = (g) => g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1), 3));

function printedMaterial(texture) { return new T.MeshStandardMaterial({ map: texture, roughness: .55, metalness: 0 }); }

// barriers: a concrete body, and a printed face toward the road. Groups of four branded panels, then two imigongo.
// The outside of tight bends gets corner arrows instead.
function buildBarriers(road, art, bends, group) {
	const L = road.length, slot = PANEL.length + PANEL.gap, count = floor(L/slot);
	const body = new R.Parts().color(0xd9d5cc).box(0, .5, 0, PANEL.length, 1, .32).color(0x6c6a66).box(0, .06, 0, PANEL.length + .04, .12, .44).done();
	const kinds = ['emblem', 'name', 'site', 'name', 'imigongoA', 'imigongoB'];
	const faces = new Map(); // texture name: spots
	const bodySpots = [];
	const outsideArrow = (s, side) => bends.find((b) => side === -b.sign && s > b.from - 14 && s < b.to + 6);
	for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
		const s = (i + .5)*slot, h = road.heading(s);
		const at = road.at(s, side*(BARRIER_D + .16));
		bodySpots.push([at.x, at.y, at.z, h]);
		const bend = outsideArrow(s, side);
		const name = bend ? (bend.sign > 0 ? 'arrowRight' : 'arrowLeft') : kinds[(i + (side > 0 ? 3 : 0)) % kinds.length];
		const f = road.at(s, side*(BARRIER_D - .005), .52);
		// the face looks at the road: on the right side it turns round, so its text runs the right way for the driver
		(faces.get(name) ?? faces.set(name, []).get(name)).push([f.x, f.y, f.z, h + (side > 0 ? PI : 0)]);
	}
	group.add(R.copies(body, bodySpots));
	const plane = new T.PlaneGeometry(PANEL.length, PANEL.height);
	for (const [name, spots] of faces) {
		const mesh = new T.Mesh(plane, printedMaterial(art.texture(name)));
		const c = R.copies(mesh, spots); c.traverse((o) => { o.castShadow = false; }); group.add(c);
	}
}

// kerbs on both edges of tight bends: earth red and off white blocks
function buildKerbs(road, bends, group) {
	const kerb = new R.Parts().color(0x9e3f24).box(0, .03, 0, 1.4, .08, .8).color(0xefece4).box(1.4, .03, 0, 1.4, .08, .8).done();
	const spots = [];
	for (const b of bends) for (const side of [-1, 1]) for (let s = b.from - 6; s < b.to + 6; s += 2.8) { const p = road.at(s, side*7.25); spots.push([p.x, p.y, p.z, road.heading(s)]); }
	const k = R.copies(kerb, spots); k.traverse((o) => { o.castShadow = false; }); group.add(k);
}

// a double faced sign: two planes back to back, each the right way round from its own side
// gap: half the thickness of what the sign is mounted on
export function twoFaced(width, height, front, back = front, gap = .01) {
	const g = new T.Group(), geo = new T.PlaneGeometry(width, height);
	const a = new T.Mesh(geo, printedMaterial(front)), b = new T.Mesh(geo, printedMaterial(back)); b.rotation.y = PI;
	a.position.z = gap; b.position.z = -gap; g.add(a, b); return g;
}

// the start and finish arch at metre 90, the Rally logo on both faces
function buildStartArch(road, art, group, s = 90) {
	const g = new T.Group(), frame = new R.Parts().color(0x1a1a1a);
	for (const d of [-11, 11]) frame.box(0, 4.3, d, .9, 8.6, .9).color(0x2a2a2a).box(0, .2, d, 1.6, .4, 1.6).color(0x1a1a1a);
	frame.box(0, 8.2, 0, 1.2, 1.2, 23).color(0xb5cc3c).box(0, 6.62, 0, 1.24, .08, 22.2);
	g.add(frame.done());
	// the front looks back down the road at the cars coming in; its text reads left to right for them
	const board = twoFaced(13.2, 2.2, art.texture('archRally'), art.texture('archRally'), .63); board.position.set(0, 7.75, 0); board.rotation.y = -PI/2;
	g.add(board);
	road.place(g, s, 0, 0, 0); g.position.y = road.at(s, 0).y;
	group.add(g);
	// the line, the grid boxes, and the name painted on the road
	const paint = new T.MeshStandardMaterial({ color: 0xf0f0f0, roughness: .7, transparent: true, opacity: .92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
	const line = new T.Mesh(new T.PlaneGeometry(.8, 14).rotateX(-PI/2), paint); road.place(line, s, 0, 0, .05); group.add(line);
	for (const [gs, d] of [[s - 8, -2.8], [s - 14, 2.8], [s - 20, -2.8], [s - 26, 2.8]]) {
		const box = new T.Group();
		for (const [x, z, w, h] of [[1.6, 0, .25, 2.6], [0, 1.2, 3.2, .2], [0, -1.2, 3.2, .2]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-PI/2), paint); m.position.set(x, 0, z); box.add(m); }
		road.place(box, gs, d, 0, .05); group.add(box);
	}
	const name = art.canvas('name');
	const nameTex = new T.CanvasTexture(name); nameTex.colorSpace = T.SRGBColorSpace; nameTex.anisotropy = 8;
	const painted = new T.Mesh(new T.PlaneGeometry(11, 2.75).rotateX(-PI/2), new T.MeshStandardMaterial({ map: nameTex, roughness: .8, transparent: true, opacity: .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
	// the text's top points along the road and it reads left to right for the driver
	painted.geometry.rotateY(-PI/2); road.place(painted, s + 14, 0, 0, .05); group.add(painted);
}

// the tunnel: the demo's shell with gaps for the sun, portals with NEST Gates over both mouths, lit panels inside
function buildTunnel(road, art, group) {
	const wall = R.matte({ color: 0x8c877e, side: T.DoubleSide }), r = BARRIER_D + .4;
	const arch = Array.from({ length: 17 }, (_, i) => [-cos(i/16*PI)*r, sin(i/16*PI)*7 - .1]);
	for (let s = TUNNEL.from; s < TUNNEL.to; s += 12) group.add(road.strip(arch, wall, { from: s, to: min(s + 9.5, TUNNEL.to), step: .5, shadow: true }));
	// portals: a thick face round each mouth with the name board above it. Local x across the road, z back toward the
	// cars coming to this face
	for (const [s, facing] of [[TUNNEL.from, 0], [TUNNEL.to, PI]]) {
		const mouth = new T.Group();
		const outer = new T.Shape(); outer.moveTo(-16, -.1); outer.lineTo(16, -.1); outer.lineTo(16, 11.8); outer.lineTo(-16, 11.8); outer.closePath();
		const hole = new T.Path(); arch.forEach(([d, h], i) => (i ? hole.lineTo(d, h + .02) : hole.moveTo(d, -.1))); hole.closePath();
		outer.holes.push(hole);
		const face = new T.Mesh(white(new T.ExtrudeGeometry(outer, { depth: 1.2, bevelEnabled: false })), R.matte({ color: 0xb3ab9d }));
		face.castShadow = face.receiveShadow = true; face.position.z = -.6; mouth.add(face);
		const board = twoFaced(13.2, 2.2, art.texture('archName'), art.texture('archName'), .63); board.position.set(0, 9.4, 0); mouth.add(board);
		mouth.position.copy(road.at(s, 0)); mouth.rotation.y = road.heading(s) - PI/2 + facing;
		group.add(mouth);
	}
	// inside, near the way out: a hanging board, so the exit carries the name for the driver too
	const hang = new T.Group(), sign = new T.Mesh(new T.PlaneGeometry(8, 1.33), printedMaterial(art.texture('archName')));
	hang.add(sign, new T.Mesh(white(new T.BoxGeometry(8.1, 1.4, .12).translate(0, 0, -.07)), R.matte({ color: 0x1a1a1a })));
	for (const x of [-3.5, 3.5]) hang.add(new T.Mesh(white(new T.CylinderGeometry(.04, .04, 1.2).translate(x, 1.2, -.07)), R.matte({ color: 0x333333 })));
	hang.position.copy(road.at(TUNNEL.to - 4, 0, 5.05)); hang.rotation.y = road.heading(TUNNEL.to - 4) - PI/2; group.add(hang);
	// lit panels on the walls inside: they glow a little in the dark
	const lit = new T.MeshBasicMaterial({ map: art.texture('name'), toneMapped: true, color: 0xcfcfcf });
	const litSite = new T.MeshBasicMaterial({ map: art.texture('site'), toneMapped: true, color: 0xcfcfcf });
	const geo = new T.PlaneGeometry(3.2, .8);
	let i = 0;
	for (let s = TUNNEL.from + 10; s < TUNNEL.to - 8; s += 14, i++) for (const side of [-1, 1]) {
		const m = new T.Mesh(geo, (i + (side > 0 ? 1 : 0)) % 2 ? litSite : lit), p = road.at(s, side*(BARRIER_D - .2), 1.75);
		m.position.copy(p); m.rotation.y = road.heading(s) + (side > 0 ? PI : 0); group.add(m);
	}
}

// the dirt fades onto the asphalt over about 8 m: loose dirt spread in steps
function buildDirtFades(road, group) {
	const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), rnd = R.random(9);
	for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,72,40,${.25 + rnd()*.6})`; const r = 1 + rnd()*7; g.beginPath(); g.arc(rnd()*256, rnd()*256, r, 0, PI*2); g.fill(); }
	const tex = new T.CanvasTexture(c); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(1/6, 1/6); tex.colorSpace = T.SRGBColorSpace;
	const dirt = ZONES.find((z) => z.surface === 'dirt'), lift = PROFILE.map(([d, h]) => [d, h + .012]);
	for (const [edge, dir] of [[dirt.from, -1], [dirt.to, 1]]) for (let k = 0; k < 4; k++) {
		const m = new T.MeshStandardMaterial({ map: tex, transparent: true, opacity: .8 - k*.18, roughness: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
		const a = edge + dir*k*2.2, b = a + dir*2.2;
		group.add(road.strip(lift, m, { from: min(a, b), to: max(a, b), step: 1.1 }));
	}
}

// The racing surface: clean dark asphalt, rubber laid down in two tyre tracks along the racing line, and the engine's
// cracks only in a few worn patches. The engine's asphalt shader is extended after it is built, not changed.
// line: the racing line offset (metres right of the middle) every 2 m
const WORN = [[368, 398], [903, 926], [1554, 1576]];
function lineTexture(line, n) {
	const data = new Uint8Array(n);
	for (let i = 0; i < n; i++) data[i] = Math.round(R.clamp((line(i*2) + 8)/16)*255);
	const t = new T.DataTexture(data, n, 1, T.RedFormat, T.UnsignedByteType);
	Object.assign(t, { wrapS: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearFilter, needsUpdate: true });
	return t;
}
function cleanAsphalt(material, line, length) {
	const n = Math.round(length/2), tex = lineTexture(line, n), old = material.onBeforeCompile, key = material.customProgramCacheKey();
	const worn = WORN.map(([a, b]) => `smoothstep(${a - 6}., ${a + 2}., vRoad.y)*smoothstep(${b + 6}., ${b - 2}., vRoad.y)`).join(' + ');
	const swap = (src, a, b) => { if (!src.includes(a)) throw new Error(`the engine asphalt shader changed: ${a.slice(0, 40)}`); return src.replace(a, b); };
	material.onBeforeCompile = (s, r) => {
		old.call(material, s, r);
		s.uniforms.rcLineTex = { value: tex };
		let f = s.fragmentShader;
		// cracks are only deep (parallax) and dark inside the worn patches
		f = swap(f, 'float high(vec2 p,vec2 a,vec2 b){return textureGrad(rcRoad,p/rcTile,a,b).r;}',
			'uniform sampler2D rcLineTex; float rcWorn; float high(vec2 p,vec2 a,vec2 b){vec4 q=textureGrad(rcRoad,p/rcTile,a,b); return q.r+.6*q.g*(.6+.8*q.b)*(1.-rcWorn);}');
		f = swap(f, 'rcG=normalize(vNormal);', `rcWorn=clamp(${worn},0.,1.)*smoothstep(.3,.62,noise(vRoad/5.).b+.15); rcG=normalize(vNormal);`);
		f = swap(f, '(.72+.6*noise(vRoad/31.).a)', '(.86+.28*noise(vRoad/31.).a)');
		f = swap(f, '(.3+.5*rcR.b*f+.35*f*f)', '(.42+.34*rcR.b*f+.24*f*f)');
		f = swap(f, 'rcR.g*0.88);}', `rcR.g*.88*rcWorn);
			{ // rubber: two dark tracks where the tyres run on the racing line, a little darker between them
				float L=texture(rcLineTex,vec2(vRoad.y/${(n*2).toFixed(1)},.5)).r*16.-8.,dd=vRoad.x-L;
				float tracks=exp(-pow((abs(dd)-.8)/.3,2.)),band=exp(-pow(dd/2.4,2.)),streak=.5+.5*noise(vec2(vRoad.x*2.3,vRoad.y/11.)).b;
				diffuseColor.rgb*=1.-(.6*tracks*streak+.2*band);
			}}`);
		s.fragmentShader = f;
	};
	material.customProgramCacheKey = () => key + 'clean';
	return material;
}

// the sky: a soft, not too saturated blue, pale toward the horizon
export const SKY = { zenith: 0x4673ad, horizon: 0xd3dde6 };
// soft haze over the far hills: two see through rings in the horizon colour, thick at the foot, gone by 140 m up.
// They only cover what is beyond them, so the circuit itself stays clear
function farHaze(group) {
	for (const [r, a] of [[420, .3], [680, .38]]) {
		const m = new T.ShaderMaterial({
			transparent: true, depthWrite: false, side: T.BackSide, fog: false,
			uniforms: { c: { value: new T.Color(SKY.horizon) }, a: { value: a } },
			vertexShader: 'varying float y; void main(){ y = (modelMatrix*vec4(position, 1.)).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
			fragmentShader: 'uniform vec3 c; uniform float a; varying float y; void main(){ gl_FragColor = vec4(c, a*(1. - smoothstep(10., 140., y))); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
		});
		const ring = new T.Mesh(new T.CylinderGeometry(r, r, 300, 72, 1, true).translate(0, 120, 0), m);
		ring.renderOrder = 1; ring.frustumCulled = false; group.add(ring);
	}
}

// world: the driving world (its road has the curvature used to find the bends)
export function buildCircuit(scene, art, world, { quality = 'medium' } = {}) {
	const road = R.track(POINTS), L = road.length, group = new T.Group(), near = distanceField(road), bends = findBends(world.road);
	// surfaces
	const dirt = ZONES.find((z) => z.surface === 'dirt'), tar = cleanAsphalt(R.asphalt({ width: road.width, tint: 0x72767e }), racingLine(world.road, {}).offset, L);
	group.add(road.strip(PROFILE, tar, { from: 0, to: dirt.from }));
	group.add(road.strip(PROFILE, R.asphalt({ lines: false, tint: 0xb5653a, depth: .055 }), { from: dirt.from, to: dirt.to }));
	group.add(road.strip(PROFILE, tar, { from: dirt.to, to: L }));
	buildDirtFades(road, group);
	// land: near, and the far hills under and round it
	const height = makeHeight(road, near), color = makeColor(height, near);
	const land = R.land(road, { height, color, cells: quality === 'low' ? 200 : 280, size: 700, flat: 11, blend: 30 });
	group.add(land);
	const far = new T.PlaneGeometry(2600, 2600, 110, 110).rotateX(-PI/2), fp = far.attributes.position, fc = [];
	for (let i = 0; i < fp.count; i++) {
		const x = fp.getX(i), z = fp.getZ(i), inside = 1 - R.smooth(335, 350, max(abs(x), abs(z)));
		const y = height(x, z) - 40*inside; // well under the near land, which it meets at the edge
		fp.setY(i, y); fc.push(...new T.Color(color(x, z, y)).multiplyScalar(.95).toArray());
	}
	far.setAttribute('color', new T.Float32BufferAttribute(fc, 3)); far.computeVertexNormals();
	const farMesh = new T.Mesh(far, R.matte({ grain: .5, tile: 9 })); farMesh.receiveShadow = true; group.add(farMesh);
	farHaze(group);
	// the lake
	const water = R.water({ width: LAKE.width, length: LAKE.length, color: 0x1f8a8a });
	water.position.set(LAKE.x, LAKE.y, LAKE.z); group.add(water);
	// see through water (transmission) makes three.js draw the whole scene a second time whenever the lake is in view.
	// High keeps it; Medium and Low keep the engine's ripples on plain transparent water
	// A dark surface lets the sky reflection and the ripples carry the look; the shore shows through the shallows
	if (quality !== 'high') Object.assign(water.material, { transmission: 0, transparent: true, opacity: .9, depthWrite: false, color: new T.Color(0x0f3438), envMapIntensity: 2.4, roughness: .05 });
	// the engine's round spray points are replaced by the sheets and streaks in effects.js
	for (const c of water.children) if (c.isPoints) c.visible = false;
	buildBarriers(road, art, bends, group);
	buildKerbs(road, bends, group);
	buildStartArch(road, art, group);
	buildTunnel(road, art, group);
	scene.add(group);
	return { road, land, group, water, bends, near, height };
}

export { INK };
