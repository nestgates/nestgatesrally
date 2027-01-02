// Weapons as the player sees them: pickups over the road, missiles with a trail, mines, explosions. Only for show: the
// rules are in src/race/items.js. Every mesh is made during loading and reused, so nothing is built in the middle of a race.
// Each kind has its own shape as well as its own colour.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { random: rnd, sin, cos, PI, min } = Math;
const COLOR = { nitro: 0xb5cc3c, missile: 0xff6a30, mine: 0xf0f0f0 }, DANGER = 0xff3a22;

// several simple shapes as one, each with its own colour
const build = (parts) => mergeGeometries(parts.map(([g, color]) => {
	g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
	const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n*3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i*3);
	return g.setAttribute('color', new T.BufferAttribute(a, 3));
}));
const missileShape = () => build([
	[new T.CylinderGeometry(.15, .15, 1, 14).rotateZ(-PI/2), 0xf0f0f0], [new T.ConeGeometry(.15, .36, 14).rotateZ(-PI/2).translate(.68, 0, 0), 0xe0482a], [new T.CylinderGeometry(.155, .155, .12, 14).rotateZ(-PI/2).translate(.2, 0, 0), 0x1a1a1a],
	...[0, 1, 2, 3].map((i) => [new T.BoxGeometry(.34, .3, .035).translate(-.36, .24, 0).rotateX(i*PI/2 + PI/4), 0x4f4e51]), [new T.CylinderGeometry(.12, .15, .1, 14).rotateZ(-PI/2).translate(-.54, 0, 0), 0x1a1a1a],
]);
const mineShape = () => build([
	[new T.CylinderGeometry(.34, .5, .2, 20).translate(0, .1, 0), 0x2b2b2d], [new T.CylinderGeometry(.26, .34, .1, 20).translate(0, .25, 0), 0x4f4e51],
	...[0, 1, 2, 3, 4, 5].map((i) => [new T.ConeGeometry(.07, .24, 8).rotateZ(-PI/2).translate(.56, .12, 0).rotateY(i*PI/3), 0xf0f0f0]), [new T.SphereGeometry(.1, 12, 8).translate(0, .34, 0), 0xe0301e],
]);
const nitroShape = () => build([
	[new T.CylinderGeometry(.25, .25, .7, 18), 0xb5cc3c], [new T.SphereGeometry(.25, 18, 8, 0, PI*2, 0, PI/2).translate(0, .35, 0), 0xb5cc3c], [new T.CylinderGeometry(.258, .258, .16, 18).translate(0, .02, 0), 0x1a1a1a],
	[new T.CylinderGeometry(.07, .07, .2, 10).translate(0, .66, 0), 0x4f4e51], [new T.BoxGeometry(.3, .06, .08).translate(.08, .74, 0), 0x1a1a1a], [new T.CylinderGeometry(.27, .27, .06, 18).translate(0, -.36, 0), 0x1a1a1a],
]);

export function createItemLook(scene, fx, { missiles = 10, mines = 16, pickups = 24 } = {}) {
	const group = new T.Group(); group.visible = false; scene.add(group);
	const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .1, emissive: 0xffffff, emissiveIntensity: .06 });
	const flat = (opacity, more = {}) => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, toneMapped: false, ...more });
	const many = (geo, mat, n, shadow = false) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = shadow; group.add(m); return m; };
	const box = { nitro: many(nitroShape(), paint, pickups, true), missile: many(missileShape(), paint, pickups, true), mine: many(mineShape(), paint, pickups, true) };
	const ring = many(new T.RingGeometry(.82, 1.05, 36).rotateX(-PI/2), flat(.85), pickups), beam = many(new T.CylinderGeometry(.95, .95, 2.6, 24, 1, true).translate(0, 1.3, 0), flat(.14), pickups);
	const shots = many(missileShape(), paint, missiles, true), tails = many(new T.ConeGeometry(.11, .9, 10).rotateZ(PI/2).translate(-.45, 0, 0), flat(.95, { color: 0xffc46a }), missiles);
	const laid = many(mineShape(), paint, mines, true), lamps = many(new T.SphereGeometry(.13, 10, 8), flat(1, { color: DANGER }), mines), reach = many(new T.RingGeometry(1.35, 1.6, 40).rotateX(-PI/2), flat(.8, { color: DANGER }), mines);
	const all = [...Object.values(box), ring, beam, shots, tails, laid, lamps, reach];
	// instance colours exist from the start, or the first use would need a new shader
	for (const k of [ring, beam]) for (let i = 0; i < pickups; i++) k.setColorAt(i, new T.Color(0xffffff));
	const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), C = new T.Color();
	const put = (mesh, i, x, y, z, turn = 0, tip = 0, size = 1) => { M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, turn, tip, 'YXZ')), S.set(size, size, size)); mesh.setMatrixAt(i, M); };
	let time = 0, shown = [];

	const clear = () => { for (const m of all) { for (let i = 0; i < m.instanceMatrix.count; i++) put(m, i, 0, -50, 0, 0, 0, 0); m.instanceMatrix.needsUpdate = true; } };
	clear();
	return {
		group,
		// items: the race's items, or null. me: the player's race car (its own mines are harmless to it, and look it)
		update(items, me, dt) {
			group.visible = !!items; if (!items) return;
			time += dt;
			for (const m of Object.values(box)) m.userData.n = 0;
			items.boxes.forEach((b, i) => {
				const k = box[b.kind], n = k.userData.n++, size = (shown[i] = b.away > 0 ? 0 : min(1, (shown[i] ?? 1) + dt*4));
				put(k, n, b.x, b.y + 1.05 + sin(time*2.4 + i)*.1, b.z, time*1.6 + i, b.kind === 'missile' ? .45 : b.kind === 'mine' ? .5 : .2, size*1.35);
				put(ring, i, b.x, b.y + .07, b.z, 0, 0, size); put(beam, i, b.x, b.y + .05, b.z, 0, 0, size);
				C.set(COLOR[b.kind]); ring.setColorAt(i, C); beam.setColorAt(i, C);
			});
			for (let i = 0; i < missiles; i++) {
				const m = items.missiles[i]; if (!m) break;
				put(shots, i, m.x, m.y, m.z, -m.th, 0, 1.5); const bx = m.x - cos(m.th)*.95, bz = m.z - sin(m.th)*.95;
				put(tails, i, bx, m.y, bz, -m.th, 0, .9 + rnd()*.5);
				if (dt > 0) for (let n = min(6, Math.ceil(dt*150)); n > 0; n--) {
					const back = rnd()*m.v*dt;
					fx.soft.emit({ x: bx - cos(m.th)*back, y: m.y, z: bz - sin(m.th)*back, vx: (rnd() - .5)*1.2, vy: .3 + rnd()*.5, vz: (rnd() - .5)*1.2, life: .5 + rnd()*.5, size: .25, grow: 1.1, drag: 1.5, r: .85, g: .84, b: .82, a: .45, fade: 1.4 });
					fx.glow.emit({ x: bx - cos(m.th)*back, y: m.y, z: bz - sin(m.th)*back, vx: cos(m.th)*m.v*.5 + (rnd() - .5)*3, vy: (rnd() - .5)*2, vz: sin(m.th)*m.v*.5 + (rnd() - .5)*3, life: .1 + rnd()*.15, size: .03, len: .03, cap: .7, drag: 3, r: 1, g: .6, b: .15, a: 1.5, fade: 1 });
				}
			}
			for (let i = 0; i < mines; i++) {
				const q = items.mines[i]; if (!q) break;
				const mine = q.owner === me, blink = !mine && !q.flying && (time*3) % 1 < .55;
				put(laid, i, q.x, q.y, q.z, q.flying ? time*14 : 0, 0, 1.5); put(lamps, i, q.x, q.y + .62, q.z, 0, 0, blink ? 1.5 : 0);
				put(reach, i, q.x, q.y + .06, q.z, 0, 0, mine || q.flying ? 0 : 1);
			}
			// only what is there is drawn
			for (const m of Object.values(box)) m.count = m.userData.n;
			ring.count = beam.count = items.boxes.length; shots.count = tails.count = min(missiles, items.missiles.length); laid.count = lamps.count = reach.count = min(mines, items.mines.length);
			for (const m of all) m.instanceMatrix.needsUpdate = true;
			ring.instanceColor.needsUpdate = beam.instanceColor.needsUpdate = true;
		},
		// a hit: fire (less with reduced motion), sparks and dark smoke
		boom(x, y, z, big = 1) {
			// fire: soft puffs, yellow in the middle and orange outside, gone in half a second
			for (let i = 0; i < (fx.reduced ? 5 : 20)*big; i++) { const a = rnd()*PI*2, k = rnd(); fx.soft.emit({ x: x + cos(a)*k, y: y + .5 + rnd()*.8, z: z + sin(a)*k, vx: cos(a)*k*7, vy: 1 + rnd()*3, vz: sin(a)*k*7, life: .25 + rnd()*.35, size: .7 + rnd()*.5, grow: 3.5, drag: 3, r: 1, g: .85 - k*.5, b: .35 - k*.28, a: .85, fade: 1.2 }); }
			for (let i = 0; i < 46*big; i++) { const a = rnd()*PI*2, v = 4 + rnd()*14; fx.glow.emit({ x, y: y + .5, z, vx: cos(a)*v, vy: 2 + rnd()*9, vz: sin(a)*v, life: .3 + rnd()*.5, size: .035, len: .035, cap: .9, drag: 1.4, fall: 12, r: 1, g: .5 + rnd()*.3, b: .1, a: 1.8, fade: 1.1 }); }
			for (let i = 0; i < 12*big; i++) { const a = rnd()*PI*2, s = .22 + rnd()*.12; fx.soft.emit({ x: x + cos(a)*.6, y: y + .6 + rnd()*.6, z: z + sin(a)*.6, vx: cos(a)*3, vy: 1.5 + rnd()*2, vz: sin(a)*3, life: .8 + rnd()*.7, size: .8, grow: 2.2, drag: 1.8, r: s, g: s, b: s, a: .55, fade: 1.3 }); }
		},
		// picked up: a little burst in its colour
		sparkle(b) { C.set(COLOR[b.kind]); for (let i = 0; i < 16; i++) { const a = rnd()*PI*2; fx.glow.emit({ x: b.x, y: b.y + 1, z: b.z, vx: cos(a)*5, vy: 2 + rnd()*4, vz: sin(a)*5, life: .25 + rnd()*.25, size: .03, len: .03, cap: .5, drag: 2, fall: 6, r: C.r, g: C.g, b: C.b, a: 1.4, fade: 1 }); } },
	};
}
