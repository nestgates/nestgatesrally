// Effects for show only, never fed back into the driving: tyre smoke, red dust, water spray, barrier sparks and scrape
// marks, nitro embers, camera shake. Smoke, dust and mist are soft points. Sparks, embers and water droplets are
// streaks: thin quads stretched along their direction of travel. On the water every wheel also throws a thin sheet.
// With reduced motion there is no shake and no flashing.
import * as T from 'three';
import * as R from '../../engine/race.js';

const { random: rnd, min, max, abs, sin, cos, PI, sign, exp, floor } = Math;
// how many to emit this frame for a rate per second: frame rate independent, capped for one very slow frame
const count = (rate, dt, cap) => min(cap, floor(rate*dt + rnd()));

// the particle store and its physics, shared by points and streaks
function particles(n) {
	const P = Array.from({ length: n }, () => ({ life: 0, age: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, grow: 0, size: 0, len: 0, cap: 1, drag: 0, fall: 0, r: 1, g: 1, b: 1, a: 1, fade: 1 }));
	let next = 0;
	return {
		emit(o) { const p = P[next]; next = (next + 1) % n; Object.assign(p, { grow: 0, drag: 1, fall: 0, a: 1, fade: 1, len: .03, cap: 1 }, o, { age: 0 }); },
		// visit(i, p, alpha) for every particle; alpha is 0 when it is dead
		step(dt, visit) {
			for (let i = 0; i < n; i++) {
				const p = P[i];
				if (p.age >= p.life) { visit(i, p, 0); continue; }
				p.age += dt; const k = exp(-p.drag*dt);
				p.vx *= k; p.vz *= k; p.vy = p.vy*k - p.fall*dt;
				p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; p.size += p.grow*dt;
				const t = min(1, p.age/p.life);
				visit(i, p, p.a*(t < .1 ? t/.1 : 1)*(1 - t)**p.fade);
			}
		},
	};
}

// soft round points: smoke, dust, mist
function pool(n) {
	const g = new T.BufferGeometry(), pos = new Float32Array(n*3), col = new Float32Array(n*3), size = new Float32Array(n), alpha = new Float32Array(n);
	g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
	g.setAttribute('size', new T.BufferAttribute(size, 1)); g.setAttribute('alpha', new T.BufferAttribute(alpha, 1));
	const m = new T.ShaderMaterial({
		transparent: true, depthWrite: false, blending: T.NormalBlending, vertexColors: true,
		uniforms: { scale: { value: 600 } },
		vertexShader: `attribute float size, alpha; varying vec3 vC; varying float vA; uniform float scale;
			void main(){ vC = color; vA = alpha; vec4 p = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*p; gl_PointSize = size*scale/max(.5, -p.z); }`,
		fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5)*2.; if (d > 1.) discard; gl_FragColor = vec4(vC, smoothstep(1., .15, d)*vA); }',
	});
	const points = new T.Points(g, m); points.frustumCulled = false; points.renderOrder = 2;
	const store = particles(n);
	return {
		points, emit: store.emit,
		update(dt) {
			store.step(dt, (i, p, a) => { alpha[i] = a; if (!a) return; pos[i*3] = p.x; pos[i*3 + 1] = p.y; pos[i*3 + 2] = p.z; col[i*3] = p.r; col[i*3 + 1] = p.g; col[i*3 + 2] = p.b; size[i] = p.size; });
			for (const k of ['position', 'color', 'size', 'alpha']) g.attributes[k].needsUpdate = true;
		},
	};
}

// streaks: each particle is a thin quad from where it was len seconds ago to where it is now, turned to face the
// camera. size is its width in metres. hot: a white hot core along the middle (sparks, embers)
function streaks(n, hot) {
	const g = new T.BufferGeometry(), v4 = n*4;
	const pos = new Float32Array(v4*3), vel = new Float32Array(v4*3), col = new Float32Array(v4*3), wid = new Float32Array(v4), alpha = new Float32Array(v4), corner = new Float32Array(v4*2), index = new Uint32Array(n*6);
	for (let i = 0; i < n; i++) { corner.set([0, -1, 0, 1, 1, -1, 1, 1], i*8); index.set([i*4, i*4 + 2, i*4 + 1, i*4 + 1, i*4 + 2, i*4 + 3], i*6); }
	g.setIndex(new T.BufferAttribute(index, 1));
	for (const [k, a, s] of [['position', pos, 3], ['vel', vel, 3], ['color', col, 3], ['width', wid, 1], ['alpha', alpha, 1], ['corner', corner, 2]]) g.setAttribute(k, new T.BufferAttribute(a, s));
	const m = new T.ShaderMaterial({
		transparent: true, depthWrite: false, blending: T.NormalBlending, vertexColors: true, side: T.DoubleSide,
		uniforms: { height: { value: 720 } },
		vertexShader: `attribute vec3 vel; attribute vec2 corner; attribute float width, alpha; uniform float height; varying vec3 vC; varying float vA; varying vec2 vUv;
			void main(){
				vC = color; vA = alpha; vUv = corner;
				vec3 h = (modelViewMatrix*vec4(position, 1.)).xyz, t = (modelViewMatrix*vec4(position - vel, 1.)).xyz, ax = h - t;
				float L = length(ax); vec3 dir = L > 1e-4 ? ax/L : vec3(0., 1., 0.);
				float w = max(width, 1.2*max(.3, -h.z)/(projectionMatrix[1][1]*height)); // never thinner than about a pixel
				vec3 p = mix(t, h + dir*w, corner.x);
				p += normalize(cross(dir, p))*w*corner.y;
				gl_Position = alpha > 0. ? projectionMatrix*vec4(p, 1.) : vec4(2., 2., 2., 1.);
			}`,
		fragmentShader: `varying vec3 vC; varying float vA; varying vec2 vUv;
			void main(){
				float across = 1. - vUv.y*vUv.y, along = mix(.08, 1., vUv.x*vUv.x);
				vec3 c = ${hot ? 'mix(vec3(1., .96, .72), vC, smoothstep(.05, .6, abs(vUv.y))*(1. - .3*vUv.x))' : 'vC'};
				gl_FragColor = vec4(c*${hot ? '(1. + 2.2*across*vUv.x)' : '1.'}, min(1., vA*across*along));
			}`,
	});
	const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3;
	const store = particles(n);
	return {
		points: mesh, emit: store.emit,
		update(dt) {
			store.step(dt, (i, p, a) => {
				// the tail: len seconds of flight, never longer than cap metres
				const L = p.len*min(1, p.cap/max(1e-4, p.len*Math.hypot(p.vx, p.vy, p.vz)));
				for (let k = 0; k < 4; k++) {
					const j = i*4 + k; alpha[j] = a; if (!a) continue;
					pos[j*3] = p.x; pos[j*3 + 1] = p.y; pos[j*3 + 2] = p.z;
					vel[j*3] = p.vx*L; vel[j*3 + 1] = p.vy*L; vel[j*3 + 2] = p.vz*L;
					col[j*3] = p.r; col[j*3 + 1] = p.g; col[j*3 + 2] = p.b; wid[j] = p.size;
				}
			});
			for (const k of ['position', 'vel', 'color', 'width', 'alpha']) g.attributes[k].needsUpdate = true;
		},
	};
}

// a thin sheet of water thrown off a tyre: a fan of arcs going back, out and up, breaking into streaks toward its
// end. Built for about 20 m/s in the car's frame (+x forward, the wheel's side along z) and scaled with speed
const sheetGeometries = new Map();
function sheetGeometry(side) {
	if (sheetGeometries.has(side)) return sheetGeometries.get(side);
	const U = 16, V = 7, pos = [], uv = [], idx = [], T0 = .5;
	for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
		const u = i/U, v = j/V, t = u*T0, back = 5 + 4*v, out = 1.2 + 4.8*(1 - v), up = 2.2 + 3*v;
		pos.push(-back*t, max(0, up*t - 4.9*t*t), side*out*t); uv.push(u, v);
	}
	for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j*(U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
	const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
	sheetGeometries.set(side, g); return g;
}
function sheetMaterial(time) {
	return new T.ShaderMaterial({
		transparent: true, depthWrite: false, side: T.DoubleSide,
		uniforms: { op: { value: 0 }, time, seed: { value: rnd()*50 } },
		vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
		fragmentShader: `uniform float op, time, seed; varying vec2 vUv;
			float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
			float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
			void main(){
				float u = vUv.x, v = vUv.y, s = time*7. + seed;
				float streak = n(vec2(v*30., u*2.5 - s)), fine = n(vec2(v*75., u*5. - s*1.4)), apart = n(vec2(v*12., u*8. - s*1.8));
				float a = op*sin(v*3.14159)*smoothstep(0., .1, u)*pow(1. - u, 1.4);
				a *= smoothstep(.2, .65, streak*.7 + fine*.45)*mix(1., smoothstep(.35, .65, apart), smoothstep(.2, .8, u));
				gl_FragColor = vec4(mix(vec3(.95, .98, 1.), vec3(.74, .84, .88), v*.4 + fine*.3), min(1., a*.95));
			}`,
	});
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
	const soft = pool(1400), glow = streaks(900, true), drops = streaks(700, false), marks = scrapeMarks(scene), time = { value: 0 };
	scene.add(soft.points, glow.points, drops.points);
	const v3 = new T.Vector3(), shake = { amount: 0, x: 0, y: 0 };
	const engineSmoke = () => smoke && R.on.smoke.value > 0;
	const state = new Map(); // per car: timers, water sheets
	// the four water sheets of a car, made the first time it reaches the water
	const sheetsFor = (car) => car.wheels.map((w) => {
		const side = sign(w.position.z) || 1, m = new T.Mesh(sheetGeometry(side), sheetMaterial(time));
		m.position.set(w.position.x - (w.front ? 0 : .1), w.position.y - w.radius + .05, w.position.z + side*.1); m.renderOrder = 2; m.frustumCulled = false; m.visible = false; car.add(m);
		return { m, front: w.front, op: 0 };
	});

	const api = {
		reduced, shake, soft, glow, drops, marks,
		// cars: [{ c, car, player }]. dt: picture time
		update(cars, dt) {
			if (dt <= 0) { soft.update(0); glow.update(0); drops.update(0); return; }
			time.value += dt;
			for (const it of cars) {
				const { c, car } = it, st = state.get(car) ?? state.set(car, { smokeT: 0, dustT: 0, wasContact: false, contactKey: 0, sheets: null }).get(car);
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
				// water: a thin sheet off every wheel, small droplets, a light mist. More with speed
				const wet = c.surface === 'water' && v > 4;
				if (wet && !st.sheets) st.sheets = sheetsFor(car);
				if (st.sheets) {
					const want = wet ? min(1, (v - 4)/14)*(it.player ? 1 : .8) : 0, k = R.clamp(v/20, .45, 1.3);
					for (const s of st.sheets) {
						s.op += (want*(s.front ? .65 : 1) - s.op)*min(1, dt*9);
						s.m.visible = s.op > .01; s.m.material.uniforms.op.value = s.op;
						const f = s.front ? .75 : 1; s.m.scale.set(k*f, (.55 + .45*k)*f, (.7 + .3*k)*f);
					}
				}
				if (wet) {
					const fx = cos(c.thM), fz = sin(c.thM);
					for (const w of car.wheels) {
						const side = sign(w.position.z) || 1;
						w.getWorldPosition(v3);
						for (let n = count(55*min(1, v/28)*(it.player ? 1 : .35), dt, 6); n > 0; n--) {
							const out = side*(1 + rnd()*4);
							drops.emit({ x: v3.x, y: c.y + .1, z: v3.z, vx: fx*v*(.35 + rnd()*.3) - fz*out, vy: 1.5 + rnd()*3.5*min(1.4, v/22), vz: fz*v*(.35 + rnd()*.3) + fx*out, life: .45 + rnd()*.4, size: .014 + rnd()*.018, len: .02, cap: .22, drag: .5, fall: 9.8, r: .86, g: .93, b: .97, a: .85, fade: .8 });
						}
						for (let n = count((it.player ? 7 : 2)*min(1, v/25), dt, 2); n > 0; n--) soft.emit({ x: v3.x - fx*1.5, y: c.y + .5, z: v3.z - fz*1.5, vx: fx*v*.45 + (rnd() - .5)*1.5, vy: .5 + rnd(), vz: fz*v*.45 + (rnd() - .5)*1.5, life: 1 + rnd()*.6, size: .6 + rnd()*.5, grow: 1.6, drag: 2.2, fall: .2, r: .9, g: .95, b: .98, a: .16, fade: 1.3 });
					}
				}
				// barrier contact: sparks every contact, many more in the outer barrier slowdown, and a scrape mark
				if (c.contact) {
					const sd = sign(c.d), p = road.at(c.s, sd*8.98), h = road.heading(c.s), strong = c.wallSlowing;
					const n = count((strong ? 1100 : 400)*min(1.5, v/25 + .3)*(it.player ? 1 : .5), dt, 60);
					// sparks come off the barrier just behind the rear bumper and fly back along it, out toward the road and up,
					// so the car body and the barrier do not hide them. Short streaks along their flight, gone fast
					const back = road.at(c.s - 2.4, sd*8.85), inner = road.at(c.s - 2.4, sd*6.85), ix = (inner[0] - back[0])/2, iz = (inner[2] - back[2])/2;
					for (let i = 0; i < n; i++) { const out = 1.5 + rnd()*5, fw = .15 + rnd()*.5; glow.emit({ x: back[0] + cos(h)*(rnd() - .5)*1.2, y: c.y + .2 + rnd()*.4, z: back[2] + sin(h)*(rnd() - .5)*1.2, vx: cos(h)*v*fw + ix*out + (rnd() - .5)*3, vy: .6 + rnd()*4, vz: sin(h)*v*fw + iz*out + (rnd() - .5)*3, life: .16 + rnd()*.24, size: strong ? .02 : .016, len: .045, cap: .6, drag: 2, fall: 12, r: 1, g: strong ? .45 + rnd()*.2 : .55 + rnd()*.2, b: .08, a: 1.8, fade: 1.2 }); }
					if (!st.wasContact) st.contactKey++;
					marks.mark(`${car.uuid}:${st.contactKey}`, p[0], c.y + .35, p[2], -h + (sd > 0 ? PI : 0), strong, v*dt);
					if (it.player && !api.reduced) shake.amount = max(shake.amount, strong ? .1 : .05);
				} else if (st.wasContact) marks.end();
				st.wasContact = c.contact;
				// nitro: hot embers from the pipes
				if (c.burning && c.power > .3) for (const pipe of car.pipes) for (let n = count(it.player ? 54 : 24, dt, 6); n > 0; n--) {
					v3.set(...pipe).add(new T.Vector3(-.3, 0, 0)); car.localToWorld(v3);
					glow.emit({ x: v3.x, y: v3.y, z: v3.z, vx: cos(c.thM)*v*.6 + (rnd() - .5)*2, vy: rnd()*1.5, vz: sin(c.thM)*v*.6 + (rnd() - .5)*2, life: .15 + rnd()*.2, size: .018, len: .03, cap: .3, drag: 3, fall: 2, r: .75, g: .9, b: .35, a: 1.2, fade: 1 });
				}
				if (it.player && c.burning && !api.reduced) shake.amount = max(shake.amount, .012*c.power);
			}
			soft.update(dt); glow.update(dt); drops.update(dt);
			// the shake: a small random offset, it dies away quickly
			if (api.reduced) { shake.x = shake.y = 0; shake.amount = 0; }
			else { shake.x = (rnd() - .5)*2*shake.amount; shake.y = (rnd() - .5)*2*shake.amount; shake.amount *= exp(-dt*9); }
		},
		// everything on or off, for before and after pictures
		show(on) { for (const p of [soft, glow, drops, marks]) (p.points ?? p.mesh).visible = on; for (const st of state.values()) for (const s of st.sheets ?? []) s.m.visible = on && s.op > .01; },
		applyShake(camera) { if (shake.amount > 1e-4) { camera.position.x += shake.x; camera.position.y += shake.y; } },
		setScale(heightPx) { soft.points.material.uniforms.scale.value = heightPx*.9; for (const p of [glow, drops]) p.points.material.uniforms.height.value = heightPx; },
	};
	return api;
}
