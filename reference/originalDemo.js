import * as T from 'three';
import * as R from './race.js';
const newCar = R.simpleCar; // with the skill 3D Car Builder: import { car as newCar } from './car.js' instead

const renderer = new T.WebGLRenderer({powerPreference: 'high-performance'}), scene = new T.Scene(), camera = new T.PerspectiveCamera(56, 1, .3, 900), {PI, abs, sin, cos, min, hypot, atan2} = Math, rnd = R.random(4), pick = (a) => a[rnd()*a.length | 0];
const resize = () => {renderer.setPixelRatio(min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth/innerHeight;}; addEventListener('resize', resize); resize(); document.body.append(renderer.domElement);
const race = R.createRace(renderer, scene, camera, {height: 27, turn: -72}), haze = race.haze.value, sky = scene.environmentIntensity;

// The circuit: [x, z] or [x, height, z]. s = metres along it, d = metres to the right of the middle
const road = R.track([[0, 0], [120, 0], [222, 14], [262, 70], [214, 118], [226, 196], [105, 224], [65, -.5, 226], [-5, -.5, 227], [-45, 226], [-140, 235], [-225, 175], [-235, 75], [-150, 8]]), L = road.length, side = road.width/2;
const ford = road.where(30, 226).s, t0 = road.where(-225, 175).s, t1 = t0 + 94; // the lake, the tunnel
const lake = (x, z) => R.smooth(70, 40, hypot((x - 5)*.9, z - 262)), hills = (x, z) => 14*sin(x*.017 + 1)*sin(z*.014) + 5*sin(x*.05)*cos(z*.043) + 4 + 24*R.smooth(230, 340, hypot(x, z - 110));
const land = R.land(road, {height: (x, z) => R.mix(hills(x, z), -4, lake(x, z)), color: (x, z, y) => y < -.3 ? 0x9a8d68 : y > 20 ? 0x7f8a55 : 0x4f8a22}), water = R.water({width: 230, length: 150}); water.position.set(5, -.22, 262); scene.add(road.road(), land, water);

// Kerbs, barriers, town, trees, tunnel
const kerb = new R.Parts().color(0x6d28d9).box(0, .03, 0, 1.3, .1, .85).color(0xf0eee8).box(1.3, .034, 0, 1.3, .1, .85).done(), barrier = new R.Parts().color(0xb9b4a8).box(0, .4, 0, 3.7, .8, .34).box(0, .08, 0, 3.7, .2, .6).done();
for (const q of [-1, 1]) {
	scene.add(R.copies(kerb, road.along(0, ford - 60, 2.6, q*(side + .4))));
	for (const [a, b] of [[0, ford - 62], [ford + 62, t0 - 3], [t1 + 3, L - 4]]) scene.add(R.copies(barrier, road.along(a, b, 3.9, q*(side + 2))));
	for (let s = 14; s < 215; s += 17) scene.add(road.place(R.house({seed: s + q, floors: pick([2, 3]), width: 10 + rnd()*4, wall: pick([0xe8b04a, 0xd98a8a, 0x9cc7b0, 0xe6d6b8, 0xb7a5d8]), shutter: pick([0x2f5a3a, 0x7a2030, 0x2b4a7a])}), s, q*(side + 11), q > 0 ? PI : 0));
}
for (const seed of [1, 2, 3]) {
	const spots = Array.from({length: 70}, () => {const {x, z} = road.at(235 + rnd()*(L - 250), pick([-1, 1])*(side + 7 + rnd()*rnd()*45)); return [x, land.y(x, z) - .2, z, rnd()*6, .8 + rnd()*.6];});
	scene.add(R.copies(R.tree({seed, height: 9 + seed*2}), spots.filter(([x, , z]) => !lake(x, z) && abs(road.where(x, z).d) > side + 5)));
}
const arch = Array.from({length: 17}, (_, i) => [-cos(i/16*PI)*(side + 2), sin(i/16*PI)*7 - .1]), wall = R.matte({color: 0x9a968c, side: T.DoubleSide});
for (let s = t0; s < t1; s += 12) scene.add(road.strip(arch, wall, {from: s, to: s + 9.5, step: .5, shadow: true})); // the gaps let the sun rays in

// The cars, the clock
const board = document.createElement('div'); board.style = 'position:fixed;left:24px;top:20px;font:700 20px/1.4 system-ui;color:#fff;text-shadow:0 1px 6px #000c;white-space:pre'; document.body.append(board); let lap = 1, time = 0, best = 0, half = false;
const car = race.add(newCar()), rival = race.add(newCar({color: 0xe0a000})), jets = (car.pipes ?? [[-2.35, .33, -.37], [-2.35, .33, .37]]).map((p) => {const f = R.flame(); f.position.set(...p); car.add(f); return f;});
const keys = {}, held = (...k) => k.some((q) => keys[q]), turn = (a) => atan2(sin(a), cos(a)), ahead = (a) => new T.Vector3(cos(a), 0, -sin(a));
let auto = true, s = +new URLSearchParams(location.search).get('s') || 0, v = 30, steer = 0, nitro = 0, dark = 0, dir = road.heading(s), move = dir, look = dir; car.position.copy(road.at(s)); // dir: where the nose points, move: where the car really goes
for (const k of ['keydown', 'keyup']) addEventListener(k, (e) => {keys[e.code] = k === 'keydown'; auto = false;});
function drive(dt) {
	let gas = held('KeyW', 'ArrowUp'), brake = held('KeyS', 'ArrowDown'), drift = held('Space'), boost = held('ShiftLeft', 'ShiftRight'), want = held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight');
	if (auto) {// it drives by itself until a key is pressed
		const bend = abs(turn(road.heading(s + 30) - road.heading(s))), to = road.at(s + 6 + v*.45, 1.5).sub(car.position); want = R.clamp(turn(atan2(-to.z, to.x) - dir)*3.2, -1, 1);
		boost = bend < .1; drift = bend > .5; gas = v < (boost ? 54 : 38 - bend*16); brake = !boost && v > 44 - bend*18;
	}
	const p = car.position, wet = water.wet(p); nitro += ((boost && !brake) - nitro)*min(1, dt*6); v = Math.max(-8, v + (gas*11 + nitro*13 - brake*24 - v*(.12 + v*.0022 + wet*.25))*dt);
	steer += (want*.5/(1 + abs(v)*.022) - steer)*min(1, dt*8); dir += steer*v*(drift ? .55 : .37)*dt; move += turn(dir - move)*min(1, dt*(drift ? 1.7 : 7)); p.addScaledVector(ahead(move), v*dt);
	const here = road.where(p.x, p.z, s), slip = turn(dir - move), edge = side + 1.4; s = here.s; if (abs(here.d) > edge) {p.copy(road.at(s, Math.sign(here.d)*edge)); v *= 1 - dt*1.5;}
	time += dt; half ||= abs(s/L - .5) < .1; if (half && s < 40) {best = min(best || time, time); lap++; time = 0; half = false;} // a lap counts only by way of the far side
	board.textContent = `Lap ${lap}  ${time.toFixed(1)}${best ? `  best ${best.toFixed(1)}` : ''}\n${abs(v*3.6).toFixed()} km/h`;
	p.y = here.y + .02; car.rotation.set(-steer*v*.004, dir, 0, 'YXZ'); car.roll(v*dt, steer); for (const f of jets) f.power.value = nitro;
	if (abs(slip) > .12 && v > 9 && !wet) for (const w of car.wheels.slice(2)) race.smoke.puff(w.getWorldPosition(new T.Vector3()).setY(here.y + .35), ahead(move).multiplyScalar(v*.3));
	road.place(rival, s + 16 + sin(R.world.time.value*.3)*6, -3.2, 0, .02); rival.roll(v*dt);
	dark += ((s > t0 - 5 && s < t1 - 8) - dark)*min(1, dt*4); race.haze.value = haze + dark*.03; scene.environmentIntensity = sky*(1 - dark*.8); // dark and dusty in the tunnel, so the sun rays show
	look += turn(move + slip*.35 - look)*min(1, dt*5); camera.position.copy(p).addScaledVector(ahead(look), -6.6 - nitro*.8).y += 1.95; camera.lookAt(p.clone().addScaledVector(ahead(look), 4).setY(p.y + .95)); camera.fov = (camera.aspect < 1 ? 78 : 56) + nitro*9; camera.updateProjectionMatrix();
}
let last = performance.now(); renderer.setAnimationLoop((now) => {const dt = min(.05, Math.max(.001, (now - last)/1000)); last = now; drive(dt); race.update(dt); race.render();});
