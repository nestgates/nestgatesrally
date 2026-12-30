// NEST Gates Rally: menu, race, results. The driving and the race rules are pure numbers in src/driving and src/race;
// this file feeds them input, draws what they say and runs the screens.
import * as T from 'three';
import * as R from '../engine/race.js';
import { on as carOn } from '../engine/car.js';
import { thousandHills } from './driving/world.js';
import { createStepper } from './driving/stepper.js';
import { createCar } from './driving/carModel.js';
import { wrapAngle } from './driving/trackModel.js';
import { createShow, updateShow } from './driving/show.js';
import { createRaceSim, RIVALS } from './race/raceSim.js';
import { createRival } from './race/rivalDriver.js';
import { ZONES } from '../engine/track.js';
import { buildCircuit } from './world/circuit.js';
import { buildScenery } from './world/scenery.js';
import { loadLogos, brandArt } from './world/brandArt.js';
import { buildPlayerCar } from './world/playerCar.js';
import { buildRivalCar, buildGhost } from './world/rivalCars.js';
import { chaseCamera } from './world/chaseCamera.js';
import { keyboard } from './input/keyboard.js';
import { gamepad } from './input/gamepad.js';
import { createHud } from './ui/hud.js';
import { createRaceHud, ordinal, clock } from './ui/raceHud.js';
import { createScreens } from './ui/screens.js';
import { createDebugPanel } from './ui/debugPanel.js';
import { createSliders, loadTuning } from './ui/sliders.js';
import { store } from './ui/store.js';

const query = new URLSearchParams(location.search);
const freeAt = query.has('s') ? Number(query.get('s')) : query.has('auto') || query.has('shot') ? 90 : null;
const shot = query.has('shot'), quality = ['low', 'medium', 'high'].includes(query.get('q')) ? query.get('q') : 'medium';
// brief section 9. full: the engine's whole picture (reflections, haze, rays, blur); otherwise the light route
const QUALITY = {
	high: { ratio: 1.5, shadow: 2048, mirror: 256, player: .02, rival: .035, full: true },
	medium: { ratio: 1, shadow: 1024, mirror: 0, player: .025, rival: .035, full: true },
	low: { ratio: 1, shadow: 1024, mirror: 0, player: .035, rival: .045, full: false },
};
const Q = { ...QUALITY[quality], ...(query.has('nomirror') ? { mirror: 0 } : {}) };
const full = query.has('full') || (!query.has('light') && !shot && Q.full);
let auto = query.has('auto');
const ui = document.getElementById('ui'), loading = document.getElementById('loading');
await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); // let "Building the circuit" show first

// renderer and the engine. The light route by default: no reflections or full screen passes
const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance', antialias: true, preserveDrawingBuffer: shot });
const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .3, 1600);
const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize(); document.body.prepend(renderer.domElement);
const race = R.createRace(renderer, scene, camera, { height: 27, turn: -72, shadowSize: Q.shadow, mirrorSize: Math.max(16, Q.mirror) });
if (!full || !Q.mirror) { R.on.mirror.value = 0; carOn.mirror.value = 0; }
if (!full) { for (const k of ['mirror', 'parallax', 'ripples', 'smoke', 'haze', 'rays', 'blur']) R.on[k].value = 0; carOn.mirror.value = 0; }

const P = loadTuning();
const world = thousandHills();
const logos = await loadLogos(), art = brandArt(logos, renderer);
const circuit = buildCircuit(scene, art, world, { quality });
const scenery = buildScenery(scene, art, circuit, { quality });
const playerLook = buildPlayerCar(race, { logos, detail: Q.player }); // first: the player is the hero
const rivalLooks = RIVALS.map((r) => buildRivalCar(race, r, { logos, detail: Q.rival }));
const ghostLook = buildGhost(scene, playerLook.car);
for (const l of rivalLooks) l.car.visible = false;

// the screens and displays
const hud = createHud(ui), raceHud = createRaceHud(ui, world.road), screens = createScreens(ui), debug = createDebugPanel(ui), sliders = createSliders(ui, P);
raceHud.show(false);

// the game
let sim = null, looks = [], paused = false, doneAt = null, frameSnap = true, freshBest = false, choice = { mode: 'race', difficulty: 'normal' };
const FIELDS = ['x', 'y', 'z', 'thN', 'thM', 'v'];
const pick = (q) => Object.fromEntries(FIELDS.map((k) => [k, q[k]]));
const bestKey = (s) => s.mode === 'race' ? s.difficulty : 'trial';
const autoDriver = () => createRival(world, sim.line, sim.profile, P, { skill: .95, drift: .8, nitro: .9, errors: 0, seed: 3 });
const stopAuto = () => { if (auto && sim) { auto = false; sim.player.driver = null; } };

function start(mode = choice.mode, difficulty = choice.difficulty) {
	if (mode !== 'free') choice = { mode, difficulty };
	sim = createRaceSim(world, P, { mode, difficulty, seed: (Date.now() % 100000) + 1, ghost: mode === 'trial' ? store.get('ghost') : null, freeAt: mode === 'free' ? freeAt : null });
	if (auto) sim.player.driver = autoDriver();
	looks = sim.cars.map((car) => {
		const look = car.player ? playerLook : rivalLooks[RIVALS.findIndex((r) => r.number === car.number)];
		return { car: look.car, flames: look.flames, show: createShow(), was: pick(car.c), sim: car };
	});
	for (const l of rivalLooks) l.car.visible = looks.some((q) => q.car === l.car);
	screens.close(); paused = false; doneAt = null; freshBest = false;
	raceHud.show(!shot); hud.show(true);
	stepper.resync(performance.now()); frameSnap = true;
}
function toMenu() {
	sim = null; paused = false; raceHud.show(false); hud.show(false); ghostLook.visible = false;
	for (const l of rivalLooks) l.car.visible = false;
	const best = store.get('best') ?? {};
	screens.show((p) => {
		screens.el('h1', 'title', p, 'NEST Gates Rally');
		screens.el('p', 'sub', p, 'Thousand Hills · 3 laps · drift to earn nitro, burn it to pass');
		for (const [label, mode, difficulty, key] of [['Race on Easy', 'race', 'easy', 'easy'], ['Race on Normal', 'race', 'normal', 'normal'], ['Race on Hard', 'race', 'hard', 'hard'], ['Time trial', 'trial', 'normal', 'trial']]) {
			const b = screens.button(p, label, () => start(mode, difficulty), mode === choice.mode && (mode === 'trial' || difficulty === choice.difficulty) ? 'primary' : '');
			b.dataset.mode = key;
			if (best[key]) screens.el('span', 'best', b, `best lap ${clock(best[key])}`);
		}
		screens.el('p', 'keysHelp', p, 'Q accelerate · W nitro · S brake, or drift while steering · arrows steer · Esc pause');
	});
	screens.layer.querySelector('button.primary')?.focus();
}
const pause = (on = !paused) => {
	if (!sim || sim.done) return;
	paused = on;
	if (paused) screens.pause({ onResume: () => pause(false), onRestart: () => start(), onMenu: toMenu });
	else { screens.close(); stepper.resync(performance.now()); }
};

// what the race says, shown to the player
function saveBest() {
	const key = bestKey(sim), best = { ...(store.get('best') ?? {}) }, mine = sim.player.best;
	if (mine && (!best[key] || mine < best[key])) { best[key] = mine; store.set('best', best); return true; }
	return false;
}
const said = (e) => {
	const mine = e.car?.player;
	switch (e.type) {
		case 'go': raceHud.banner('Go', .9); break;
		case 'perfectStart': if (mine) hud.reward('Perfect start'); break;
		case 'slowStart': if (mine) hud.reward('Too early: wheelspin', 1.4); break;
		case 'goodDrift': if (mine) { hud.reward(e.gain > .2 ? 'Great drift' : 'Drift'); hud.firstGoodDrift(); } break;
		case 'driftBoost': if (mine) hud.reward('Drift boost'); break;
		case 'nearMiss': case 'nearMissCar': if (mine) hud.reward('Near miss'); break;
		case 'driftLost': if (mine) hud.reward('Drift lost', .8); break;
		case 'slipstream': if (mine) hud.reward('Slipstream', .9); break;
		case 'cleanLap': if (mine) hud.reward('Clean lap: nitro', 1.4); break;
		case 'newGhost': store.set('ghost', { time: e.time, samples: sim.ghost.samples.map((q) => q.map((v) => Math.round(v*100)/100)) }); break;
		case 'lap':
			if (!mine || sim.mode === 'free') break;
			if (sim.player.lap === sim.laps - 1) raceHud.banner('Final lap');
			else if (sim.player.lap < sim.laps) raceHud.banner(`Lap ${sim.player.lap + 1} of ${sim.laps}`);
			break;
		case 'playerFinish': raceHud.banner(sim.mode === 'race' ? `${ordinal(e.place)} place` : 'Finished', 2.5); freshBest = saveBest(); break;
		case 'done': doneAt = performance.now(); break;
	}
};

const stepper = createStepper({
	input: { throttle: 0, brake: 0, slide: false, steer: 0, analog: false, drift: false, nitro: false, reset: false },
	step(dt, input) {
		if (!sim || paused) return;
		for (const l of looks) l.was = pick(l.sim.c);
		sim.step(dt, input);
		for (const e of sim.events) said(e);
	},
});

// input
const kb = keyboard((t, values) => { stopAuto(); stepper.push(t, (inp) => Object.assign(inp, values)); }, {
	onKey(e) {
		if (e.code === 'KeyT') sliders.toggle();
		else if (e.code === 'F2') { e.preventDefault(); debug.toggle(); }
		else if (e.code === 'Escape') { if (sim?.done && screens.open) toMenu(); else pause(); }
	},
});
const pad = gamepad();

// the picture
const cam = chaseCamera(camera, world.road);
let last = performance.now(), frame = 0, dark = 0;
const TUNNEL = ZONES.find((z) => z.name === 'Tunnel'), sky = scene.environmentIntensity, haze = race.haze.value;
const lerpAngle = (a, b, t) => a + wrapAngle(b - a)*t;
// for the browser console and the automated checks. run(): race time at full speed, the player driven by the auto driver
const run = (seconds) => { if (!sim) return; sim.player.driver ??= autoDriver(); for (let i = 0; i < seconds*120 && !sim.done; i++) { for (const l of looks) l.was = pick(l.sim.c); sim.step(1/120, stepper.input); for (const e of sim.events) said(e); } stepper.resync(performance.now()); };
const cpu = { steps: 0, sim: 0, draw: 0, frames: 0 }; // milliseconds spent in this loop, for the frame time checks
// put the player at a metre (screenshots round the lap)
const teleport = (s, d = 0) => { if (!sim) return; Object.assign(sim.player.c, createCar(world, { s, d, v: 40/3.6 })); for (const l of looks) l.was = pick(l.sim.c); frameSnap = true; };
// all cars together near a metre, driving (frame time checks with four cars)
const pack = (s) => { if (!sim) return; sim.cars.forEach((car, i) => Object.assign(car.c, createCar(world, { s: s + 10 - i*8, d: i % 2 ? 3 : -3, v: 24 }))); for (const l of looks) l.was = pick(l.sim.c); frameSnap = true; };
window.nest = { cpu, teleport, pack, quality, full, get sim() { return sim; }, get c() { return sim?.player.c; }, P, world, stepper, start, toMenu, run, renderer, scene, camera, circuit, scenery: scenery.counts };
if (freeAt !== null) start('free'); else toMenu();
renderer.setAnimationLoop((now) => {
	const t0 = performance.now();
	const dt = Math.min(.1, Math.max(.001, (now - last)/1000)); last = now;
	const p = pad.poll();
	if (p.values && p.changed && (!kb.held() || p.values.throttle || p.values.brake || p.values.steer)) { stopAuto(); stepper.push(now, (inp) => Object.assign(inp, p.values)); }
	if (p.pressed.includes(9)) pause();
	let steps = 0;
	if (sim && !paused && !shot) steps = stepper.advance(now); else stepper.resync(now);
	const t1 = performance.now();
	const a = shot ? 1 : stepper.alpha;
	if (sim) {
		for (const l of looks) {
			const c = l.sim.c, w = l.was;
			const r = { ...c, x: w.x + (c.x - w.x)*a, y: w.y + (c.y - w.y)*a, z: w.z + (c.z - w.z)*a, thN: lerpAngle(w.thN, c.thN, a), thM: lerpAngle(w.thM, c.thM, a), v: w.v + (c.v - w.v)*a };
			l.r = r;
			updateShow(l.show, r, paused ? 0 : dt, world.road);
			l.car.position.set(r.x, r.y, r.z);
			l.car.rotation.set(l.show.roll, -r.thN, l.show.slope + l.show.pitch, 'YXZ');
			l.car.roll(paused ? 0 : r.v*dt, -l.show.steerShow);
			for (const f of l.flames) f.power.value = c.power;
		}
		const me = looks.find((l) => l.sim.player);
		cam.update(me.r, P, dt, frameSnap); frameSnap = false;
		hud.update(sim.player.c, dt);
		raceHud.update(sim, dt);
		debug.update(sim.player.c, { show: me.show, length: world.road.length, zone: world.surf.zoneAt(sim.player.c.s).name, steps }, dt);
		// the ghost of the best lap
		const pose = sim.mode === 'trial' && sim.state === 'racing' && sim.player.finish === null ? sim.ghostAt(sim.raceT - sim.player.lapStart) : null;
		ghostLook.visible = !!pose;
		if (pose) { ghostLook.position.set(pose.x, pose.y, pose.z); ghostLook.rotation.set(0, -pose.th, 0, 'YXZ'); }
		if (doneAt !== null && performance.now() - doneAt > 1200 && !screens.open) {
			hud.show(false); raceHud.show(false);
			screens.results(sim, { onAgain: () => start(), onMenu: toMenu, best: freshBest ? `New best lap: ${clock(sim.player.best)}` : null });
		}
	} else {
		// behind the menu: the camera circles slowly round the start
		const t = now/1000*.05, [x, y, z] = world.road.at(90, 0);
		camera.position.set(x + Math.cos(t)*22, y + 6, z + Math.sin(t)*22); camera.lookAt(x, y + 1, z);
	}
	// the tunnel: darker and dustier inside, faded over about 0.3 s, always back to the old values outside
	const inTunnel = sim ? (() => { const s = world.road.locate(camera.position.x, camera.position.z, sim.player.c.s - 6).s; return s > TUNNEL.from - 3 && s < TUNNEL.to - 6 ? 1 : 0; })() : 0;
	dark += (inTunnel - dark)*(1 - Math.exp(-dt/.3*3));
	scene.environmentIntensity = sky*(1 - dark*.75); race.haze.value = haze + dark*.03;
	race.update(paused || !sim ? 0 : dt);
	const t2 = performance.now();
	if (full) race.render(); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
	cpu.frames++; cpu.steps += steps; cpu.sim += t1 - t0; cpu.draw += performance.now() - t2;
	if (frame++ === 1) { loading.hidden = true; window.nestLoaded = true; }
	if (shot && frame === 12) window.nestShotReady = true;
});
