// Effects for show only, never fed back into the driving: tyre smoke, red dust, water splash, barrier sparks and scrape
// marks, nitro embers, camera shake. Particles live in two pools of points: soft ones (smoke, dust, spray) and glowing
// ones (sparks, embers). With reduced motion there is no shake and no flashing.
import * as T from 'three';
import * as R from '../../engine/race.js';

const { random: rnd, min, max, abs, sin, cos, PI, sign, exp, floor } = Math;
// how many to emit this frame for a rate per second: frame rate independent, capped for one very slow frame
const count = (rate, dt, cap) => min(cap, floor(rate*dt + rnd()));

function pool(count, additive) {
	const g = new T.BufferGeometry(), pos = new Float32Array(count*3), col = new Float32Array(count*3), size = new Float32Array(count), alpha = new Float32Array(count);
	g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
	g.setAttribute('size', new T.BufferAttribute(size, 1)); g.setAttribute('alpha', new T.BufferAttribute(alpha, 1));
	const m = new T.ShaderMaterial({
		transparent: true, depthWrite: false, blending: T.NormalBlending, vertexColors: true,
		uniforms: { scale: { value: 600 } },
		vertexShader: `attribute float size, alpha; varying vec3 vC; varying float vA; uniform float scale;
			void main(){ vC = color; vA = alpha; vec4 p = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*p; gl_PointSize = size*scale/max(.5, -p.z); }`,
		fragmentShader: additive
			? `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5)*2.; if (d > 1.) discard; gl_FragColor = vec4(mix(vec3(1., .97, .85), vC, smoothstep(.1, .6, d)), min(1., vA*(1. - d*d))); }`
			: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5)*2.; if (d > 1.) discard; gl_FragColor = vec4(vC, smoothstep(1., .15, d)*vA); }`,
	});
	const points = new T.Points(g, m); points.frustumCulled = false; points.renderOrder = additive ? 3 : 2;
	const P = Array.from({ length: count }, () => ({ life: 0, age: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, grow: 0, size: 0, drag: 0, fall: 0, r: 1, g: 1, b: 1, a: 1, fade: 1 }));
	let next = 0;
	return {
		points,
		emit(o) { const p = P[next]; next = (next + 1) % count; Object.assign(p, { grow: 0, drag: 1, fall: 0, a: 1, fade: 1 }, o, { age: 0 }); },
		update(dt) {
			for (let i = 0; i < count; i++) {
				const p = P[i];
				if (p.age >= p.life) { alpha[i] = 0; continue; }
				p.age += dt; const k = exp(-p.drag*dt);
				p.vx *= k; p.vz *= k; p.vy = p.vy*k - p.fall*dt;
				p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; p.size += p.grow*dt;
				const t = p.age/p.life;
				pos[i*3] = p.x; pos[i*3 + 1] = p.y; pos[i*3 + 2] = p.z;
				col[i*3] = p.r; col[i*3 + 1] = p.g; col[i*3 + 2] = p.b;
				size[i] = p.size; alpha[i] = p.a*(t < .1 ? t/.1 : 1)*(1 - t)**p.fade;
			}
			for (const k of ['position', 'color', 'size', 'alpha']) g.attributes[k].needsUpdate = true;
		},
	};
}

// dark scrape marks on the barrier faces where cars touched them; longer and darker in the outer barrier slowdown
function scrapeMarks(scene, count = 220) {
	const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
	const grad = g.createLinearGradient(0, 0, 256, 0); grad.addColorStop(0, 'rgba(20,18,16,0)'); grad.addColorStop(.15, 'rgba(20,18,16,.85)'); grad.addColorStop(.85, 'rgba(30,26,22,.85)'); grad.addColorStop(1, 'rgba(20,18,16,0)');
	g.fillStyle = grad; for (let i = 0; i < 14; i++) { g.globalAlpha = .3 + Math.random()*.7; g.fillRect(0, 8 + i*3.4, 256, 1.6 + Math.random()*2); }
	const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
	const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, .42), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, color: 0xffffff, side: T.DoubleSide }), count);
	mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1;
	const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), hidden = new T.Matrix4().makeScale(0, 0, 0);
	for (let i = 0; i < count; i++) mesh.setMatrixAt(i, hidden);
	mesh.count = count; scene.add(mesh);
	let next = 0, cur = null;
	return {
		mesh,
		// at: the contact on the barrier face; turn: the face's rotation; strong: in the slowdown
		mark(key, x, y, z, turn, strong, length) {
			if (!cur || cur.key !== key) { cur = { key, i: next, x, y, z, turn, len: 0 }; next = (next + 1) % count; }
			cur.len = min(14, cur.len + length);
			const cx = (cur.x + x)/2, cz = (cur.z + z)/2, L = max(.6, Math.hypot(x - cur.x, z - cur.z) + .6);
			q.setFromAxisAngle(up, turn); m.compose(new T.Vector3(cx, y + (strong ? .02 : 0), cz), q, new T.Vector3(L, strong ? 1.25 : 1, 1));
			mesh.setMatrixAt(cur.i, m); mesh.instanceMatrix.needsUpdate = true;
		},
		end() { cur = null; },
	};
}

export function createEffects(scene, race, road, { reduced = false, smoke = true } = {}) {
	const soft = pool(1400, false), glow = pool(900, true), marks = scrapeMarks(scene);
	scene.add(soft.points, glow.points);
	const v3 = new T.Vector3(), shake = { amount: 0, x: 0, y: 0 };
	const engineSmoke = () => smoke && R.on.smoke.value > 0;
	const state = new Map(); // per car: timers

	const api = {
		reduced, shake, soft, glow, marks,
		// cars: [{ c, car, player }]. dt: picture time. camera: for the shake
		update(cars, dt) {
			if (dt <= 0) { soft.update(0); glow.update(0); return; }
			for (const it of cars) {
				const { c, car } = it, st = state.get(car) ?? state.set(car, { smokeT: 0, dustT: 0, wasContact: false, contactKey: 0 }).get(car);
				const v = abs(c.v), beta = abs(R.clamp(((c.thN - c.thM + PI*3) % (PI*2)) - PI, -PI, PI)), sliding = c.drifting || beta > .14;
				const rear = car.wheels.slice(2);
				// tyre smoke on asphalt in a slide
				if (!(c.surface === 'asphalt' && sliding && v > 8)) st.smokeT = 0;
				if (c.surface !== 'dirt' || v <= 6) st.dustT = 0;
				if (c.surface === 'asphalt' && sliding && v > 8) {
					// the timers keep up with game time, so a slow frame still gets a full cloud (at most 6 bursts a frame)
					st.smokeT -= dt;
					for (let burst = 0; st.smokeT <= 0 && burst < 6; burst++) {
						st.smokeT += it.player ? .03 : .09;
						for (const w of rear) {
							w.getWorldPosition(v3); v3.y = c.y + .3;
							if (engineSmoke() && it.player) race.smoke.puff(v3, new T.Vector3(cos(c.thM)*v*.25, 0, sin(c.thM)*v*.25), .5 + beta, 2.2);
							else soft.emit({ x: v3.x, y: v3.y, z: v3.z, vx: cos(c.thM)*v*.3 + (rnd() - .5)*2, vy: .8 + rnd(), vz: sin(c.thM)*v*.3 + (rnd() - .5)*2, life: 1.4 + rnd(), size: .7, grow: 2.4, drag: 1.5, r: .95, g: .95, b: .94, a: .5, fade: 1.5 });
						}
					}
				}
				// red dust on the dirt: always a little, a cloud in a drift
				if (c.surface === 'dirt' && v > 6) {
					st.dustT -= dt;
					const every = (sliding ? .02 : .06)/(it.player ? 1 : .5);
					for (let burst = 0; st.dustT <= 0 && burst < 6; burst++) {
						st.dustT += every;
						for (const w of rear) {
							w.getWorldPosition(v3);
							const s = .7 + rnd()*.7 + (sliding ? .7 : 0);
							soft.emit({ x: v3.x + (rnd() - .5)*.4, y: c.y + .25, z: v3.z + (rnd() - .5)*.4, vx: cos(c.thM)*v*.35 + (rnd() - .5)*3, vy: .9 + rnd()*2, vz: sin(c.thM)*v*.35 + (rnd() - .5)*3, life: 1.8 + rnd()*1.6, size: s, grow: 2.6, drag: 1.3, fall: .1, r: .8 + rnd()*.06, g: .52 + rnd()*.06, b: .36, a: sliding ? .62 : .42, fade: 1.2 });
						}
					}
				}
				// water: spray from all four wheels, more with speed
				if (c.surface === 'water' && v > 4) {
					for (const w of car.wheels) for (let n = count(60*min(1, v/30)*(it.player ? 1 : .3), dt, 6); n > 0; n--) {
						w.getWorldPosition(v3); const side = (rnd() - .5)*6;
						soft.emit({ x: v3.x, y: c.y + .15, z: v3.z, vx: cos(c.thM)*v*.5 - sin(c.thM)*side, vy: 2 + rnd()*3.5*min(1.4, v/22), vz: sin(c.thM)*v*.5 + cos(c.thM)*side, life: .7 + rnd()*.5, size: .22 + rnd()*.22, grow: .6, drag: .6, fall: 9, r: .9, g: .96, b: .98, a: .75, fade: 1 });
						if (rnd() < (it.player ? .45 : .15)) soft.emit({ x: v3.x, y: c.y + .3, z: v3.z, vx: cos(c.thM)*v*.4 + (rnd() - .5)*1.5, vy: 1 + rnd()*1.5, vz: sin(c.thM)*v*.4 + (rnd() - .5)*1.5, life: .9 + rnd()*.6, size: .8 + rnd()*.6, grow: 2.2, drag: 2, fall: .5, r: .93, g: .97, b: 1, a: .4, fade: 1.4 });
					}
				}
				// barrier contact: sparks every contact, many more in the outer barrier slowdown, and a scrape mark
				if (c.contact) {
					const sd = sign(c.d), p = road.at(c.s, sd*8.98), h = road.heading(c.s), strong = c.wallSlowing;
					const n = count((strong ? 1100 : 400)*min(1.5, v/25 + .3)*(it.player ? 1 : .5), dt, 60);
					// sparks come off the rear corner on the barrier and fly back along it, out toward the road and up,
					// so the car body and the barrier do not hide them
					const back = road.at(c.s - 1.4, sd*8.9), inner = road.at(c.s - 1.4, sd*6.9), ix = (inner[0] - back[0])/2, iz = (inner[2] - back[2])/2;
					for (let i = 0; i < n; i++) { const out = .5 + rnd()*4, fw = .15 + rnd()*.5; glow.emit({ x: back[0] + cos(h)*(rnd() - .5)*1.2, y: c.y + .25 + rnd()*.45, z: back[2] + sin(h)*(rnd() - .5)*1.2, vx: cos(h)*v*fw + ix*out, vy: 1.5 + rnd()*4, vz: sin(h)*v*fw + iz*out, life: .3 + rnd()*.45, size: strong ? .12 : .09, drag: 2, fall: 12, r: 1, g: strong ? .45 + rnd()*.2 : .65 + rnd()*.2, b: strong ? .05 : .2, a: 1.4, fade: .6 }); }
					if (!st.wasContact) st.contactKey++;
					marks.mark(`${car.uuid}:${st.contactKey}`, p[0], c.y + .35, p[2], -h + (sd > 0 ? PI : 0), strong, v*dt);
					if (it.player && !api.reduced) shake.amount = max(shake.amount, strong ? .1 : .05);
				} else if (st.wasContact) marks.end();
				st.wasContact = c.contact;
				// nitro: hot embers from the pipes
				if (c.burning && c.power > .3) for (const pipe of car.pipes) for (let n = count(it.player ? 54 : 24, dt, 6); n > 0; n--) {
					v3.set(...pipe).add(new T.Vector3(-.3, 0, 0)); car.localToWorld(v3);
					glow.emit({ x: v3.x, y: v3.y, z: v3.z, vx: cos(c.thM)*v*.6 + (rnd() - .5)*2, vy: rnd()*1.5, vz: sin(c.thM)*v*.6 + (rnd() - .5)*2, life: .2 + rnd()*.25, size: .07, drag: 3, fall: 2, r: .75, g: .9, b: .35, a: 1.2, fade: 1 });
				}
				if (it.player && c.burning && !api.reduced) shake.amount = max(shake.amount, .012*c.power);
			}
			soft.update(dt); glow.update(dt);
			// the shake: a small random offset, it dies away quickly
			if (api.reduced) { shake.x = shake.y = 0; shake.amount = 0; }
			else { shake.x = (rnd() - .5)*2*shake.amount; shake.y = (rnd() - .5)*2*shake.amount; shake.amount *= exp(-dt*9); }
		},
		applyShake(camera) { if (shake.amount > 1e-4) { camera.position.x += shake.x; camera.position.y += shake.y; } },
		setScale(heightPx) { for (const p of [soft, glow]) p.points.material.uniforms.scale.value = heightPx*.9; },
	};
	return api;
}
void sin;
