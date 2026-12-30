// NEST Gates Rally, Phase 1: the car drives on the grey circuit
import * as T from 'three';
import * as R from '../engine/race.js';
import { on as carOn } from '../engine/car.js';
import { thousandHills, START_METRE } from './driving/world.js';
import { createCar, stepCar } from './driving/carModel.js';
import { createStepper } from './driving/stepper.js';
import { createBot } from './driving/bot.js';
import { wrapAngle } from './driving/trackModel.js';
import { createShow, updateShow } from './driving/show.js';
import { buildGreyCircuit } from './world/greyCircuit.js';
import { buildPlayerCar } from './world/playerCar.js';
import { chaseCamera } from './world/chaseCamera.js';
import { keyboard } from './input/keyboard.js';
import { gamepad } from './input/gamepad.js';
import { createHud } from './ui/hud.js';
import { createDebugPanel } from './ui/debugPanel.js';
import { createSliders, loadTuning } from './ui/sliders.js';

const query = new URLSearchParams(location.search);
const startS = Number(query.get('s') ?? START_METRE), shot = query.has('shot'), full = query.has('full');
let auto = query.has('auto');
const ui = document.getElementById('ui'), loading = document.getElementById('loading'), pausedBox = document.getElementById('paused');
await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); // let "Building the circuit" show first

// renderer and the engine. Phase 1 uses the light route: no reflections or full screen passes
const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance', antialias: true, preserveDrawingBuffer: shot });
const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .3, 900);
const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize(); document.body.prepend(renderer.domElement);
const race = R.createRace(renderer, scene, camera, { height: 27, turn: -72 });
if (!full) { for (const k of ['mirror', 'parallax', 'ripples', 'smoke', 'haze', 'rays', 'blur']) R.on[k].value = 0; carOn.mirror.value = 0; }

const P = loadTuning();
const world = thousandHills();
buildGreyCircuit(scene);
const { car, flames } = buildPlayerCar(race);

// the driving
const c = createCar(world, { s: startS });
const FIELDS = ['x', 'y', 'z', 'thN', 'thM', 'v'];
const pick = (q) => Object.fromEntries(FIELDS.map((k) => [k, q[k]]));
let was = pick(c);
const bot = createBot(world, P);
const hud = createHud(ui), debug = createDebugPanel(ui), sliders = createSliders(ui, P);
const events = (e) => {
	if (e.type === 'goodDrift') { hud.reward(e.gain > .2 ? 'Great drift' : 'Drift'); hud.firstGoodDrift(); }
	else if (e.type === 'driftBoost') hud.reward('Drift boost');
	else if (e.type === 'nearMiss') hud.reward('Near miss');
	else if (e.type === 'driftLost') hud.reward('Drift lost', .8);
};
const stepper = createStepper({
	input: { throttle: 0, brake: 0, slide: false, steer: 0, analog: false, drift: false, nitro: false, reset: false },
	step(dt, input) { was = pick(c); stepCar(c, auto ? bot(c) : input, dt, P, world); c.events.forEach(events); c.events.length = 0; },
});

// input
let paused = false;
const pause = (on = !paused) => { paused = on; pausedBox.hidden = !paused; if (!paused) stepper.resync(performance.now()); };
const kb = keyboard((t, values) => { auto = false; stepper.push(t, (inp) => Object.assign(inp, values)); }, {
	onKey(e) {
		if (e.code === 'KeyT') sliders.toggle();
		else if (e.code === 'F2') { e.preventDefault(); debug.toggle(); }
		else if (e.code === 'Escape') pause();
	},
});
const pad = gamepad();

// the picture
const show = createShow(), cam = chaseCamera(camera, world.road);
let last = performance.now(), frame = 0;
const lerpAngle = (a, b, t) => a + wrapAngle(b - a)*t;
window.nest = { c, P, world, stepper }; // for the browser console and the screenshot run
renderer.setAnimationLoop((now) => {
	const dt = Math.min(.1, Math.max(.001, (now - last)/1000)); last = now;
	const p = pad.poll();
	if (p.values && p.changed && (!kb.held() || p.values.throttle || p.values.brake || p.values.steer)) { auto = false; stepper.push(now, (inp) => Object.assign(inp, p.values)); }
	if (p.pressed.includes(9)) pause();
	const steps = paused || shot ? 0 : stepper.advance(now);
	const a = shot ? 1 : stepper.alpha;
	const r = { ...c, x: was.x + (c.x - was.x)*a, y: was.y + (c.y - was.y)*a, z: was.z + (c.z - was.z)*a, thN: lerpAngle(was.thN, c.thN, a), thM: lerpAngle(was.thM, c.thM, a), v: was.v + (c.v - was.v)*a };
	updateShow(show, r, paused ? 0 : dt, world.road);
	car.position.set(r.x, r.y, r.z);
	car.rotation.set(show.roll, -r.thN, show.slope + show.pitch, 'YXZ');
	car.roll(paused ? 0 : r.v*dt, -show.steerShow);
	for (const f of flames) f.power.value = c.power;
	cam.update(r, P, dt, frame === 0);
	hud.update(c, dt);
	debug.update(c, { show, length: world.road.length, zone: world.surf.zoneAt(c.s).name, steps }, dt);
	race.update(paused ? 0 : dt);
	if (full) race.render(); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
	if (frame++ === 1) { loading.hidden = true; window.nestLoaded = true; }
	if (shot && frame === 12) window.nestShotReady = true;
});
