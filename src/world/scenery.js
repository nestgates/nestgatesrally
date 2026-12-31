// What stands beside the road: low warm houses with metal roofs, banana plants, eucalyptus and shade trees, tea rows,
// stands with a crowd, and the NEST Gates flags, banners, billboards and braking boards. Everything is kept behind the
// barriers and away from the inside of bends, so nothing blocks the road, the racing line or the view into a bend.
import * as T from 'three';
import * as R from '../../engine/race.js';
import { ZONES } from '../../engine/track.js';
import { twoFaced, white } from './circuit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, abs, PI, floor, min, max } = Math;
const zone = (name) => ZONES.find((z) => z.name === name);
const DENSITY = { high: 1, medium: .6, low: .25 };

// a house of our own: plain walls in warm colours, a low metal roof, a veranda, barred windows. The front looks along +z
export function houseModel({ seed = 1, wall = 0xd9a441, roof = 0x8b9095, trim = 0xf0ebe0, door = 0x5a3a26 } = {}) {
	const r = R.random(seed), P = new R.Parts(), w = 7 + floor(r()*3)*1.5, d = 5.5 + r()*1.5, h = 2.9 + r()*.4, pitch = .2 + r()*.08, over = .45;
	P.color(new T.Color(wall).multiplyScalar(.72)).box(0, .3, 0, w + .06, .6, d + .06); // the splash of red earth at the foot
	P.color(wall).box(0, h/2 + .3, 0, w, h - .6, d);
	P.color(trim).box(0, h + .05, 0, w + .1, .12, d + .1);
	// roof: two sheets with ribs
	const half = d/2 + over, sheet = half/cos(pitch), rise = half*Math.tan(pitch), roofC = new T.Color(roof);
	for (const side of [-1, 1]) {
		P.color(roofC).box(0, h + .12 + rise/2, side*half/2, w + 2*over, .05, sheet, [side*pitch, 0, 0]);
		P.color(roofC.clone().multiplyScalar(.82));
		for (let i = 0; i < 9; i++) P.box(-w/2 - over + (i + .5)*(w + 2*over)/9, h + .16 + rise/2, side*half/2, .07, .05, sheet, [side*pitch, 0, 0]);
	}
	P.color(roofC.clone().multiplyScalar(.7)).box(0, h + .14 + rise, 0, w + 2*over, .08, .2);
	// veranda across the front
	P.color(0xb9b2a5).box(0, .08, d/2 + 1.1, w*.8, .16, 2.2);
	P.color(roofC).box(0, h - .25, d/2 + 1.15, w*.82, .05, 2.4, [.08, 0, 0]);
	for (const x of [-1, 1]) P.color(0x6d5a44).box(x*w*.38, (h - .3)/2, d/2 + 2.1, .14, h - .3, .14);
	// door and windows, front and back; windows on the ends
	P.color(door).box(-w*.12, 1.15, d/2 + .03, 1, 2.1, .06);
	const win = (x, z, turn) => { P.at(0, 0, 0, turn); P.color(trim).box(x, 1.75, z, 1.2, 1.1, .05).color(0x23292f).box(x, 1.75, z + Math.sign(z)*.02, 1, .9, .05); P.color(0x3a3a3a); for (const k of [-.3, 0, .3]) P.box(x + k, 1.75, z + Math.sign(z)*.05, .04, .9, .04); P.at(0, 0, 0, 0); };
	win(w*.22, d/2 + .03, 0); win(-w*.25, -d/2 - .03, 0); win(w*.2, -d/2 - .03, 0);
	win(0, w/2 + .03, PI/2); win(0, w/2 + .03, -PI/2);
	return P.done(R.matte({ grain: .4, tile: 1.6 }));
}
const HOUSES = [
	{ wall: 0xd9a441, roof: 0x8b9095 }, { wall: 0xc46a3f, roof: 0x8e3b2a }, { wall: 0xe6d3ad, roof: 0x3f5f8a }, { wall: 0xa7c09a, roof: 0x8b9095 },
	{ wall: 0x9cb8c8, roof: 0x8e3b2a, trim: 0xeae3d4 }, { wall: 0xd8a08c, roof: 0x4d6e4a }, { wall: 0xe8c27a, roof: 0x5a6068, door: 0x2f4f6f },
];

export function bananaModel(seed = 1) {
	const r = R.random(seed), P = new R.Parts().color(0x7d8f3a), H = 2.3 + r()*.8;
	P.tube([[0, 0, 0], [.05, H*.5, 0], [0, H, .03]], .17, .1, 7);
	for (let i = 0; i < 8; i++) {
		const a = i*2.4 + r(), droop = .3 + r()*.6, len = 1.8 + r()*.8, c = new T.Color(i % 4 === 3 ? 0x9caa44 : 0x5f9e35).offsetHSL((r() - .5)*.04, 0, (r() - .5)*.06);
		P.at(0, H - .1, 0, a).color(c).box(len/2*cos(droop), len/2*sin(droop)*.6 + .15, 0, len, .03, .52, [0, 0, droop*.8]).color(0x88a04a).box(len/2*cos(droop), len/2*sin(droop)*.6 + .17, 0, len, .05, .05, [0, 0, droop*.8]);
	}
	P.at(0, 0, 0, 0).color(0x5d7a2a).box(.22, H - .55, .1, .25, .45, .25);
	return P.done(R.matte({ grain: .3, tile: 1 }));
}
// a row of tea: two clipped bushes with rounded shoulders and a lighter flush of new leaves on top. About 100 triangles
function teaModel() {
	const P = new R.Parts(), r = R.random(4);
	for (const x of [-1.45, 1.45]) {
		const h = .74 + r()*.1, dark = new T.Color(0x34602a).offsetHSL(0, 0, (r() - .5)*.04);
		P.color(dark).box(x, h*.42, 0, 2.85, h*.84, .78);
		for (const side of [-1, 1]) P.box(x, h*.7, side*.36, 2.8, .22, .34, [side*.55, 0, 0]);
		P.color(0x4f8a33).box(x, h*.86, 0, 2.75, .12, .62).color(0x62a03e).box(x, h*.93, 0, 2.5, .05, .4);
	}
	return P.done(R.matte({ grain: .6, tile: .8 }));
}
// eucalyptus of our own: a slim pale trunk with rough dark bark at the foot, a few branches reaching up, and loose
// drooping clumps of dark blue green leaves. Varied in height, lean, bark and leaf colour by seed
const LEAVES = [0x3f5e4d, 0x4b6a55, 0x58735d, 0x3a5447];
const BARK = [0xd6cfbf, 0xcbc2ae, 0xdedacd, 0xc4bca9];
export function eucalyptusModel(seed, { height = 18, leaves = LEAVES[0], bark = BARK[0], glow = .5 } = {}) {
	const r = R.random(seed), H = height, P = new R.Parts(), lean = (r() - .5)*.1*H, bend = (r() - .5)*.05*H, turn = r()*PI*2;
	const at = (t) => [sin(turn)*lean*t*t + cos(turn)*bend*sin(t*PI), H*t, cos(turn)*lean*t*t - sin(turn)*bend*sin(t*PI)];
	P.color(new T.Color(bark).multiplyScalar(.78)).tube([at(0), at(.05), at(.11)], H*.016, H*.013, 7); // rough bark at the foot
	P.color(bark).tube([at(.09), at(.4), at(.7), at(.97)], H*.013, H*.0035, 7);
	const tips = [at(.98)], n0 = 4 + floor(r()*3);
	for (let i = 0; i < n0; i++) {
		const t = .48 + .42*i/n0 + r()*.05, o = at(t), a = i*2.4 + r(), up = .6 + r()*.5, len = H*(.16 + r()*.14);
		const d = [cos(a)*cos(up), sin(up), sin(a)*cos(up)], end = [o[0] + d[0]*len, o[1] + d[1]*len, o[2] + d[2]*len];
		P.color(bark).tube([o, [o[0] + d[0]*len*.5, o[1] + d[1]*len*.55, o[2] + d[2]*len*.5], end], H*.0045, H*.0016, 5);
		tips.push(end, [o[0] + d[0]*len*.55, o[1] + d[1]*len*.55, o[2] + d[2]*len*.55]);
	}
	// cards of leaves round the tips, hanging a little below them, lit like one loose crown
	const crown = new T.Vector3(...at(.82)), pos = [], nor = [], uv = [], col = [], c = new T.Color(), V = (x, y, z) => new T.Vector3(x, y, z);
	for (const q of tips) for (let k = 0; k < 11; k++) {
		const m = V(q[0] + (r() - .5)*H*.15, q[1] - r()*H*.09, q[2] + (r() - .5)*H*.15), a = V(r() - .5, r() - .5, r() - .5).normalize(), b = V(r() - .5, r() - .5, r() - .5).cross(a).normalize();
		const s = H*(.055 + .03*r()), out = m.clone().sub(crown).normalize();
		c.set(leaves).offsetHSL((r() - .5)*.03, (r() - .5)*.08, (r() - .5)*.07);
		for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(...m.clone().addScaledVector(a, x*s).addScaledVector(b, y*s*1.35).toArray()); nor.push(...out.toArray()); uv.push(x/2 + .5, y/2 + .5); col.push(c.r, c.g, c.b); }
	}
	const g = new T.BufferGeometry();
	g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
	g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
	const tree = new T.Group(); tree.add(P.done(R.matte({ grain: .35, tile: 1.5 })), new T.Mesh(g, R.leaf({ glow })));
	return tree;
}
export const eucalyptusSet = () => [[2, 17, 0, 0], [5, 21, 1, 1], [8, 19, 2, 2], [11, 23, 3, 3], [14, 15, 1, 2]].map(([seed, height, l, b]) => eucalyptusModel(seed, { height, leaves: LEAVES[l], bark: BARK[b] }));

// people in the stands: heads, shoulders, arms, different heights. Some wave, some hold small flags, a few cheer with
// both arms up. Each pose is two instanced meshes, the shirt (a colour for each person) and the rest (skin, hair,
// trousers, flags). The raised arms wave in the vertex shader, so it costs nothing on the processor
const SKIN = [0x5e3b28, 0x7a5038], TROUSERS = [0x2c2a35, 0x3a3f4a, 0x4a3b2e, 0x23262e], FLAG = [0xb5cc3c, 0x1a1a1a, 0xf0f0f0];
function personModel(pose, skin, r) {
	const shirt = new R.Parts().color(0xffffff), rest = new R.Parts();
	rest.color(TROUSERS[floor(r()*TROUSERS.length)]).box(-.1, .4, 0, .16, .8, .2).box(.1, .4, 0, .16, .8, .2);
	shirt.add(new T.CylinderGeometry(.21, .16, .56, 7).translate(0, 1.08, 0)).box(0, 1.33, 0, .5, .12, .25);
	rest.color(skin).box(0, 1.43, 0, .08, .1, .08).add(new T.IcosahedronGeometry(.115, 1).scale(1, 1.15, 1).translate(0, 1.56, 0));
	rest.color(0x17120f).add(new T.IcosahedronGeometry(.12, 1).scale(1.02, .62, 1.04).translate(0, 1.63, -.015));
	const up = (side) => pose === 3 || (side > 0 && pose > 0);
	for (const side of [-1, 1]) {
		if (!up(side)) { shirt.box(side*.29, 1.18, 0, .1, .3, .11, [0, 0, side*.08]); rest.color(skin).box(side*.31, .9, 0, .085, .32, .09); continue; }
		shirt.box(side*.34, 1.49, 0, .1, .3, .11, [0, 0, -side*.35]);
		rest.color(skin).box(side*.42, 1.76, 0, .085, .3, .09, [0, 0, -side*.15]);
		if (pose === 2) rest.color(0x2b2b2b).box(side*.45, 2.1, 0, .022, .62, .022).color(FLAG[floor(r()*FLAG.length)]).box(side*(.45 + .16), 2.28, 0, .3, .2, .012);
	}
	const sway = (geo) => { const p = geo.attributes.position, s = new Float32Array(p.count); if (pose) for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.39 && abs(p.getX(i)) > .2) s[i] = Math.sign(p.getX(i)); geo.setAttribute('sway', new T.BufferAttribute(s, 1)); return geo; };
	return [sway(mergeGeometries(shirt.list)), sway(mergeGeometries(rest.list))];
}
// the raised arms turn round the shoulder, each person at their own beat
function waving(material) {
	material.onBeforeCompile = (s) => {
		s.uniforms.rcT = R.world.time;
		s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float rcT;').replace('#include <begin_vertex>', `#include <begin_vertex>
			if (sway != 0.) { float a = sway*.42*sin(rcT*5.2 + float(gl_InstanceID)*2.3); vec2 o = vec2(sway*.26, 1.36), q = transformed.xy - o; transformed.xy = o + vec2(q.x*cos(a) - q.y*sin(a), q.x*sin(a) + q.y*cos(a)); }`);
	};
	material.customProgramCacheKey = () => 'crowd waving';
	return material;
}
function crowd(spots, rnd) {
	const shirts = [0xf0f0f0, 0x1a1a1a, 0xb5cc3c, 0xc0392b, 0x2f5fa8, 0xe8b04a, 0x6a3d8a, 0x3d8a5a, 0xd8d0c0, 0xe07a2f];
	const shirtMat = waving(new T.MeshLambertMaterial({ vertexColors: true })), restMat = waving(new T.MeshLambertMaterial({ vertexColors: true }));
	const r = R.random(23), models = [];
	for (let pose = 0; pose < 4; pose++) for (const skin of SKIN) models.push(personModel(pose, skin, r));
	const pick = () => { const q = rnd(), pose = q < .55 ? 0 : q < .78 ? 1 : q < .9 ? 2 : 3; return pose*SKIN.length + floor(rnd()*SKIN.length); };
	const groups = models.map(() => []);
	for (const s of spots) groups[pick()].push(s);
	const g = new T.Group(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color();
	groups.forEach((list, i) => {
		if (!list.length) return;
		const [shirtGeo, restGeo] = models[i], a = new T.InstancedMesh(shirtGeo, shirtMat, list.length), b = new T.InstancedMesh(restGeo, restMat, list.length);
		list.forEach(([x, y, z, turn], j) => {
			const k = .9 + rnd()*.2; q.setFromAxisAngle(up, turn + (rnd() - .5)*.6); m.compose(new T.Vector3(x, y, z), q, new T.Vector3(k, k*(.93 + rnd()*.14), k));
			a.setMatrixAt(j, m); b.setMatrixAt(j, m); a.setColorAt(j, c.setHex(shirts[floor(rnd()*shirts.length)]));
		});
		a.receiveShadow = b.receiveShadow = true; g.add(a, b);
	});
	return g;
}

export function buildScenery(scene, art, circuit, { quality = 'medium' } = {}) {
	const { road, land, near, bends, barrier: B, grow: G } = circuit, L = road.length, group = new T.Group(), rnd = R.random(17), dens = DENSITY[quality] ?? .6;
	const ground = (x, z) => land.y(x, z);
	const insideOfBend = (s, side) => bends.some((b) => side === b.sign && s > b.from - 60 && s < b.to + 20); // keeps the view into the bend open
	// a spot beside the road, or null when it is too close to any part of the road (other laps of the circuit too)
	const spot = (s, d, clear) => { const p = road.at(s, d), n = near(p.x, p.z); if (n.dist < clear) return null; return [p.x, ground(p.x, p.z), p.z]; };
	const facing = (s, side) => road.heading(s) + (side > 0 ? PI : 0); // the front looks at the road
	const inZone = (s, ...names) => names.some((n) => { const z = zone(n); return s >= z.from && s < z.to; });
	const loop = (s) => ((s % L) + L) % L;

	// houses and banana plants: the city start, the ends of the hill climb, the Village, the last bends.
	// G: how much wider than 14 m the road is, on each side: every distance from the middle grows by it
	const houseSpots = HOUSES.map(() => []), bananaSpots = [[], []];
	const village = zone('Village');
	const town = [[0, 300, 15], [1580, L, 15], [300, 380, 22], [560, 640, 22], [village.from - 10, village.to + 30, 12]];
	for (const [from, to, gap] of town) for (let s = from + 6; s < to; s += gap*(.8 + rnd()*.5)) for (const side of [-1, 1]) {
		if (insideOfBend(s, side) || rnd() < .15) continue;
		const d = side*(19 + G + rnd()*9), p = spot(s, d, 16 + G); if (!p) continue;
		const k = floor(rnd()*HOUSES.length); houseSpots[k].push([...p, facing(s, side) + (rnd() - .5)*.2, 1]);
		for (let b = 0; b < 2 + rnd()*3; b++) { const q = spot(s + (rnd() - .5)*12, d + side*(4 + rnd()*5), 13 + G); if (q) bananaSpots[b % 2].push([...q, rnd()*6, .8 + rnd()*.5]); }
		// a second row further back
		if (rnd() < .6) { const q = spot(s + 5, side*(33 + G + rnd()*12), 28 + G); if (q) houseSpots[(k + 3) % HOUSES.length].push([...q, facing(s, side) + (rnd() - .5)*.5, 1]); }
	}
	HOUSES.forEach((h, i) => { if (houseSpots[i].length) group.add(R.copies(houseModel({ seed: i + 3, ...h }), houseSpots[i])); });
	bananaSpots.forEach((sp, i) => { if (sp.length) group.add(R.copies(bananaModel(i + 1), sp)); });

	// trees: eucalyptus on the hill climb and the eucalyptus run, shade trees in the tea and round the Village
	const euc = eucalyptusSet();
	const shade = R.tree({ seed: 7, height: 10, wide: .62, leaves: 0x4c7a2c, bark: 0x4a3b2e, cards: 15 });
	shade.traverse((o) => { if (o.isMesh && o.material.alphaTest) o.material = R.leaf({ glow: .7 }); }); // less sun through the leaves: no washed out crowns
	const eucSpots = euc.map(() => []), shadeSpots = [];
	const forest = [['Hill climb', 9, 14, 70], ['Eucalyptus run', 5, 12.5, 45], ['Tunnel', 12, 18, 60], ['Final bends', 16, 16, 60], ['City start', 30, 30, 70], ['Village', 24, 42, 80]];
	for (const [name, every, dMin, dMax] of forest) {
		const z = zone(name);
		for (let s = z.from; s < z.to; s += every/dens) for (const side of [-1, 1]) {
			if (insideOfBend(s, side) && rnd() < .85) continue;
			const d = side*(dMin + G + rnd()*rnd()*(dMax - dMin)), p = spot(s + rnd()*every, d, dMin + G - 1.5); if (!p) continue;
			eucSpots[floor(rnd()*euc.length)].push([p[0], p[1] - .2, p[2], rnd()*6, .75 + rnd()*.5]);
		}
	}
	for (const name of ['Tea fields', 'Village']) {
		const z = zone(name);
		for (let s = z.from; s < z.to; s += 22/dens) for (const side of [-1, 1]) {
			if (insideOfBend(s, side)) continue;
			const p = spot(s + rnd()*10, side*(26 + G + rnd()*50), 24 + G); if (p) shadeSpots.push([p[0], p[1] - .2, p[2], rnd()*6, .8 + rnd()*.5]);
		}
	}
	// a ring of trees on the far hills, cheap and far away
	for (let i = 0; i < 160*dens; i++) { const a = rnd()*PI*2, r = 380 + rnd()*260, x = cos(a)*r, z = sin(a)*r; shadeSpots.push([x, circuit.height(x, z) - .5, z, rnd()*6, 1.3 + rnd()*.8]); }
	// only trees near the road cast shadows: far shadows cost frame time and nobody sees them
	const cast = (model, spots) => {
		const near = spots.filter(([x, , z]) => circuit.near(x, z).dist < 34 + G), far = spots.filter((p) => !near.includes(p));
		if (near.length) group.add(R.copies(model, near));
		if (far.length) { const c = R.copies(model, far); c.traverse((o) => { o.castShadow = false; }); group.add(c); }
	};
	eucSpots.forEach((sp, i) => cast(euc[i], sp));
	cast(shade, shadeSpots);

	// tea: rows along the road on both sides of the tea fields, following the ground
	const teaSpots = [], tea = zone('Tea fields');
	for (let s = tea.from + 4; s < tea.to - 4; s += 6.2) for (const side of [-1, 1]) for (let row = 0; row < 26; row++) {
		const d = side*(13 + G + row*2.1); if (insideOfBend(s, side) && row < 4) continue;
		const p = road.at(s, d), n = near(p.x, p.z); if (n.dist < 12.5 + G) continue;
		teaSpots.push([p.x, ground(p.x, p.z) - .1, p.z, road.heading(s), 1]);
	}
	const teaRows = R.copies(teaModel(), teaSpots); teaRows.traverse((o) => { o.castShadow = false; }); group.add(teaRows);

	// stands with a crowd: the start straight on both sides, the hairpin outside, the Village, the last bends
	const stand = new R.Parts(), standMat = R.matte({ color: 0xffffff, grain: .2 });
	for (let k = 0; k < 4; k++) stand.color(k % 2 ? 0x9a958c : 0xaaa59c).box(0, .45 + k*.6, k*1.1, 30, .9 + k*1.2, 1.1);
	const standMesh = stand.done(standMat);
	const people = [], stands = [[40, 70, 1], [100, 130, -1], [100, 130, 1], [1660, 1690, -1], [village.from + 60, village.from + 90, 1], [village.to - 80, village.to - 50, -1]];
	const hairpin = bends.find((b) => b.from > 380 && b.from < 430); if (hairpin) stands.push([hairpin.from - 62, hairpin.from - 32, -hairpin.sign]); // on the approach, clear of the billboard
	for (const [a, b, side] of stands) {
		const s = (a + b)/2, d = side*(B + 5.5), p = road.at(s, d), g = new T.Group(), y = road.at(s, 0).y;
		const m = standMesh.clone(); m.position.set(0, 0, 0); g.add(m);
		// a printed front: name panels along the stand's face
		for (let i = 0; i < 7; i++) { const f = new T.Mesh(new T.PlaneGeometry(3.84, .96), new T.MeshStandardMaterial({ map: art.texture(i % 2 ? 'name' : 'site'), roughness: .6 })); f.position.set(-12.6 + i*4.2, .48, -.56); f.rotation.y = PI; g.add(f); }
		g.position.set(p.x, y, p.z); g.rotation.y = road.heading(s) + (side > 0 ? 0 : PI); // the low step toward the road
		group.add(g); g.updateMatrixWorld(true);
		for (let k = 0; k < 4; k++) for (let i = 0; i < 30*dens + 6; i++) {
			const v = new T.Vector3(-14.5 + (i + rnd()*.4)*29/(30*dens + 6), .9 + k*1.2, k*1.1 + .1).applyMatrix4(g.matrixWorld);
			people.push([v.x, v.y, v.z, g.rotation.y + PI]);
		}
	}
	if (people.length) group.add(crowd(people, rnd));

	// flags behind the barriers: on the start straight, round the hairpin, through the Village and the last bends
	const flagGeo = new T.PlaneGeometry(.9, 3.6), pole = new T.CylinderGeometry(.05, .06, 6.2).translate(0, 3.1, 0), poleMat = R.matte({ color: 0x2b2b2b }); white(pole);
	const flagMats = ['flagDark', 'flagLight'].map((n) => new T.MeshStandardMaterial({ map: art.texture(n), roughness: .7 }));
	const flagRuns = [[20, 290, 24], [380, 460, 20], [village.from + 10, village.to - 10, 26], [1510, 1745, 22]];
	const flagSpots = [[], []], poleSpots = [];
	let fi = 0;
	for (const [a, b, every] of flagRuns) for (let s = a; s < b; s += every) for (const side of [-1, 1]) {
		if (insideOfBend(s, side)) continue;
		const d = side*(B + 1.6), p = road.at(s, d), h = road.heading(s);
		// the flag turns toward the cars coming, so they read it as they arrive. Two faces: right on both sides
		const coming = road.at(loop(s - 35), 0), turn = Math.atan2(coming.x - p.x, coming.z - p.z); void h;
		poleSpots.push([p.x, p.y, p.z, 0]);
		const off = new T.Vector3(.5, 4.15, 0).applyAxisAngle(new T.Vector3(0, 1, 0), turn);
		flagSpots[fi++ % 2].push([p.x + off.x, p.y + off.y, p.z + off.z, turn]);
	}
	const poles = R.copies(new T.Mesh(pole, poleMat), poleSpots); poles.traverse((o) => { o.castShadow = false; }); group.add(poles);
	flagSpots.forEach((sp, i) => {
		const front = new T.Mesh(flagGeo, flagMats[i]), back = new T.Mesh(flagGeo, flagMats[i]); back.rotation.y = PI; back.position.z = -.01;
		const g = new T.Group(); g.add(front, back);
		const c = R.copies(g, sp); c.traverse((o) => { o.castShadow = false; }); group.add(c);
	});

	// standing banners behind the barriers, between the flags: the barrier panels again, larger and higher. On the wider
	// road they stand further from the middle, so they are larger again, to read the same from the middle of the road
	const bannerKinds = ['name', 'emblem', 'site'], bannerSpots = bannerKinds.map(() => []), frameSpots = [];
	const big = (B + 1.9)/10.9; // as large, seen from the middle, as they were beside the 14 m road
	for (const [a, b, every] of [[30, 280, 24], [1515, 1740, 22], [village.from + 13, village.to - 10, 26], [300, 620, 46]]) for (let s = a + every/2; s < b; s += every) for (const side of [-1, 1]) {
		if (insideOfBend(s, side)) continue;
		const d = side*(B + 1.9), p = road.at(s, d), h = road.heading(s), turn = h + (side > 0 ? PI : 0) + side*.25; // faces the road, a little toward the cars coming
		frameSpots.push([p.x, p.y, p.z, turn]);
		bannerSpots[floor(s/every + (side > 0 ? 1 : 0)) % 3].push([p.x, p.y + 1.95*big, p.z, turn]);
	}
	const frame = new R.Parts().color(0x2b2b2b).box(-2.35*big, .75*big, -.05, .08, 1.5*big, .08).box(2.35*big, .75*big, -.05, .08, 1.5*big, .08).box(0, 1.95*big, -.06, 4.9*big, 1.3*big, .06).done();
	group.add(R.copies(frame, frameSpots));
	bannerKinds.forEach((k, i) => { if (!bannerSpots[i].length) return; const m = new T.Mesh(new T.PlaneGeometry(4.8*big, 1.2*big), new T.MeshStandardMaterial({ map: art.texture(k), roughness: .6 })); const c = R.copies(m, bannerSpots[i]); c.traverse((o) => { o.castShadow = false; }); group.add(c); });

	// billboards on the outside of the main bends, turned to the driver coming in
	const boards = ['boardEmblem', 'boardTagline', 'boardRally'];
	const boardFor = (i) => boards[i % boards.length];
	const main = bends.concat([{ from: 660, to: 690, sign: 1, apex: 676 }, { from: 1675, to: 1700, sign: 1, apex: 1688 }, { from: village.from + 120, to: village.from + 140, sign: 1, apex: village.from + 130 }]).filter((b, i, a) => a.findIndex((o) => abs(o.from - b.from) < 25) === i);
	main.forEach((b, i) => {
		const side = -b.sign, s = b.from + 6;
		for (const extra of [0, 34]) { // 34 m apart: the boards are wider on the wider road, and at 20 m the near one hid the far one
			const d = side*(B + 12 + extra*.25), p = spot(s + extra, d, 18 + G); if (!p) continue;
			const target = road.at(loop(s + extra - 70), 0), g = new T.Group();
			const k = (B + 12)/21; // the further from the middle, the larger, so it reads the same from the middle of the road
			const face = new T.Mesh(new T.PlaneGeometry(12*k, 4*k), new T.MeshStandardMaterial({ map: art.texture(boardFor(i + (extra ? 1 : 0))), roughness: .55 }));
			const backBox = new T.Mesh(white(new T.BoxGeometry(12*k + .3, 4*k + .3, .25).translate(0, 0, -.14)), R.matte({ color: 0x2a2a2a }));
			face.position.y = backBox.position.y = 3.6 + 2*k; g.add(face, backBox);
			for (const x of [-4*k, 4*k]) g.add(new T.Mesh(white(new T.BoxGeometry(.3, 1.6 + 2*k, .3).translate(x, (1.6 + 2*k)/2, -.2)), R.matte({ color: 0x3a3a3a })));
			g.position.set(p[0], min(p[1], road.at(s, 0).y + .5), p[2]);
			g.rotation.y = Math.atan2(target.x - p[0], target.z - p[2]); // the face (local +z) looks at the cars coming
			g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
			group.add(g);
		}
	});

	// braking boards before the tight bends, on the outside: 150, 100, 50
	for (const b of bends) {
		if (b.radius > 56) continue;
		const side = -b.sign;
		for (const [n, back] of [['board150', 150], ['board100', 100], ['board50', 50]]) {
			const s = loop(b.from - back + 8), p = road.at(s, side*(B + 1.4)), g = new T.Group();
			const kb = (B + 1.4)/10.4, face = new T.Mesh(new T.PlaneGeometry(1.4*kb, 1.82*kb), new T.MeshStandardMaterial({ map: art.texture(n), roughness: .6 }));
			face.position.y = 1.4 + .9*kb; g.add(face, new T.Mesh(white(new T.BoxGeometry(.12, 1.4 + .9*kb, .12).translate(0, (1.4 + .9*kb)/2, -.1)), R.matte({ color: 0x333333 })));
			const target = road.at(loop(s - 60), side*2);
			g.position.copy(p); g.rotation.y = Math.atan2(target.x - p.x, target.z - p.z);
			group.add(g);
		}
	}
	scene.add(group);
	return { group, counts: { houses: houseSpots.flat().length, trees: eucSpots.flat().length + shadeSpots.length, tea: teaSpots.length, people: people.length, flags: poleSpots.length } };
}
void max;
