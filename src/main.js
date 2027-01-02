// NEST Gates Rally: menu, race, results. The driving and the race rules are pure numbers in src/driving and src/race;
// this file feeds them input, draws what they say and runs the screens.
import * as T from 'three';
import * as R from '../engine/race.js';
import { on as carOn } from '../engine/car.js';
import { thousandHills, ROAD_WIDTH } from './driving/world.js';
import { createStepper } from './driving/stepper.js';
import { createCar } from './driving/carModel.js';
import { wrapAngle } from './driving/trackModel.js';
import { createShow, updateShow } from './driving/show.js';
import { createRaceSim, prepareRace, RIVALS } from './race/raceSim.js';
import { createRival } from './race/rivalDriver.js';
import { CARS, carById, carTuning, carKeep } from './driving/cars.js';
import { ZONES } from '../engine/track.js';
import { buildCircuit, SKY } from './world/circuit.js';
import { buildScenery } from './world/scenery.js';
import { loadLogos, brandArt } from './world/brandArt.js';
import { createEffects } from './world/effects.js';
import { createItemLook } from './world/itemLook.js';
import { buildPlayerCar, circuitReflections, reflectStill } from './world/playerCar.js';
import { buildRivalCar, buildGhost, buildPeerCar, PAINT } from './world/rivalCars.js';
import { chaseCamera, CAMERAS, CAMERA_NAMES } from './world/chaseCamera.js';
import { keyboard } from './input/keyboard.js';
import { gamepad } from './input/gamepad.js';
import { createHud } from './ui/hud.js';
import { createRaceHud, ordinal, clock } from './ui/raceHud.js';
import { createItemHud } from './ui/itemHud.js';
import { createScreens } from './ui/screens.js';
import { createDebugPanel } from './ui/debugPanel.js';
import { createSliders, loadTuning } from './ui/sliders.js';
import { store } from './ui/store.js';
import { createMenus } from './ui/menus.js';
import { createOnlineMenus } from './ui/onlineMenus.js';
import { createNameTags } from './ui/nameTags.js';
import { createOnline } from './net/online.js';
import { createAccount } from './net/account.js';
import { cleanCode, cleanName, newCode } from './net/portal.js';
import { openRoom } from './net/realtime.js';
import { openRoom as openTabRoom } from './net/tabRoom.js';
import { createSound } from './audio/sound.js';
import { touchControls, touchFirst } from './input/touch.js';

const query = new URLSearchParams(location.search);
const freeAt = query.has('s') ? Number(query.get('s')) : query.has('auto') || query.has('shot') ? 90 : null;
const LEVELS = ['low', 'medium', 'high'], shot = query.has('shot');
// ?width=28: another road width to compare, metres edge to edge (everything beside the road follows it)
const roadWidth = query.has('width') ? Math.min(40, Math.max(10, Number(query.get('width')) || ROAD_WIDTH)) : ROAD_WIDTH;
const quality = LEVELS.includes(query.get('q')) ? query.get('q') : LEVELS.includes(store.get('quality')) ? store.get('quality') : 'medium';
const measureFirst = !query.has('q') && !shot && freeAt === null && !query.has('auto') && store.get('quality') === null;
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
const loadFill = document.getElementById('loadFill'), loadText = document.getElementById('loadText');
// the loading bar: each step is drawn before the next heavy one starts
const progress = async (k, text) => { if (loadFill) loadFill.style.width = `${Math.round(k*100)}%`; if (loadText) loadText.textContent = text; await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
await progress(.03, 'Starting');

// no WebGL 2: say so clearly and stop
const hasGl2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (!hasGl2) {
	loading.hidden = true;
	const box = document.createElement('div'); box.className = 'noGl';
	box.innerHTML = '<div><h1>This game needs WebGL 2</h1><p>Your browser or graphics driver does not offer WebGL 2, so the 3D picture cannot be drawn.</p><p>Try an up to date Chrome, Edge or Firefox, check that hardware acceleration is turned on in the browser settings, and update the graphics driver.</p></div>';
	document.body.append(box); window.nestNoGl = true;
	await new Promise(() => {}); // nothing more to do
}

// renderer and the engine. The light route by default: no reflections or full screen passes
const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance', antialias: true, preserveDrawingBuffer: shot });
const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, .3, 1600);
const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize(); document.body.prepend(renderer.domElement);
const race = R.createRace(renderer, scene, camera, { height: 27, turn: -72, shadowSize: Q.shadow, mirrorSize: Math.max(16, Q.mirror), zenith: SKY.zenith, horizon: SKY.horizon });
if (!full || !Q.mirror) { R.on.mirror.value = 0; carOn.mirror.value = 0; }
if (!full) { for (const k of ['mirror', 'parallax', 'ripples', 'smoke', 'haze', 'rays', 'blur']) R.on[k].value = 0; carOn.mirror.value = 0; }
// ?off=ripples,haze and so on: switch single engine effects off, for speed probes
for (const k of (query.get('off') ?? '').split(',')) if (k in R.on) R.on[k].value = 0;

const P = loadTuning();
if (store.get('assist') !== null) P.assist = store.get('assist');
await progress(.08, 'Laying out the circuit');
const world = thousandHills({ width: roadWidth });
// the panels are printed with Montserrat: it must be loaded first (at most 3 s, then the fallback font)
await Promise.race([Promise.all(['500 40px Montserrat', '700 40px Montserrat', '800 40px Montserrat'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
await progress(.14, 'Printing the NEST Gates panels');
const logos = await loadLogos(), art = brandArt(logos, renderer);
await progress(.22, 'Building the hills, the village and the tunnel');
const circuit = buildCircuit(scene, art, world, { quality });
await progress(.55, 'Planting tea, trees and the town');
const scenery = buildScenery(scene, art, circuit, { quality });
await progress(.75, 'Building the cars');
let carId = carById(query.get('car') ?? store.get('car')).id;
const playerLook = buildPlayerCar(race, { logos, detail: Q.player, id: carId }); // first: the player is the hero
await progress(.86, 'Building the rivals');
const rivalLooks = RIVALS.map((r) => buildRivalCar(race, r, { logos, detail: Q.rival }));
let ghostLook = buildGhost(scene, playerLook.body);
// the paint reflects the circuit: one still picture all round a place on the eucalyptus run, taken now
const reflectFrom = world.road.at(1330, 0);
playerLook.env = circuitReflections(renderer, scene, [playerLook.car, ...rivalLooks.map((l) => l.car)], [reflectFrom[0], reflectFrom[1] + 1.2, reflectFrom[2]]);
await progress(.95, 'Warming up');
// reduced motion: no camera shake, no streaks, no blur
const motionSetting = () => store.get('reduced') ?? 'auto';
const wantsReduced = () => query.has('reduced') || motionSetting() === 'on' || (motionSetting() === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);
let reduced = wantsReduced();
if (reduced) R.on.blur.value = 0;
const fx = createEffects(scene, race, world.road, { reduced, smoke: full, barrier: world.surf.barrier });
const applyReduced = () => { reduced = wantsReduced(); fx.reduced = reduced; R.on.blur.value = full && !reduced ? 1 : 0; };
const itemLook = createItemLook(scene, fx);
fx.setScale(innerHeight); addEventListener('resize', () => fx.setScale(innerHeight));
const rush = document.createElement('div'); rush.className = 'rush'; ui.prepend(rush); // the nitro speed streaks round the edges
for (const l of rivalLooks) l.car.visible = false;

// the screens and displays
const hud = createHud(ui), raceHud = createRaceHud(ui, world.road), itemHud = createItemHud(ui);
// touch sits under the menus
// touch: corner speed is automatic unless it is switched off in Settings
const touchCorner = () => (store.get('touchCorner') ?? 1) === 1;
const touch = touchControls(ui, (t, values) => { stopAuto(); stepper.push(t, (inp) => Object.assign(inp, values)); }, { onPause: () => pause(), corner: touchCorner });
const screens = createScreens(ui), debug = createDebugPanel(ui), sliders = createSliders(ui, P);
const menus = createMenus(screens, { logoUrl: `${import.meta.env?.BASE_URL ?? './'}logos/rally.png` });
// the engine and effects start quieter than before, under the music, so the game is less noisy
const volumes = { master: .8, engine: .5, effects: .55, music: .7, ...(store.get('volumes') ?? {}) };
const sound = createSound({ volumes, base: import.meta.env?.BASE_URL ?? './' });
for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, () => sound.unlock(), true);
raceHud.show(false);

// the game
let sim = null, looks = [], paused = false, doneAt = null, frameSnap = true, freshBest = false, choice = { mode: 'race', difficulty: 'normal' };
const FIELDS = ['x', 'y', 'z', 'thN', 'thM', 'v'];
const pick = (q) => Object.fromEntries(FIELDS.map((k) => [k, q[k]]));
// with weapons on, pickups and hits change lap times, so those races keep their own best laps
const bestKey = (s) => s.mode === 'race' ? s.difficulty + (s.items ? 'Weapons' : '') : 'trial';
let weapons = store.get('weapons') ?? true;
const autoDriver = () => createRival(world, sim.line, sim.profile, P, { skill: .95, drift: .8, nitro: .9, errors: 0, seed: 3 });
const stopAuto = () => { if (auto && sim) { auto = false; sim.player.driver = null; } };

let seenControls = !!store.get('seenControls');
function begin(mode, difficulty) {
	if (seenControls) return start(mode, difficulty);
	menus.controls({ onGo: () => { seenControls = true; store.set('seenControls', true); start(mode, difficulty); } });
}
function start(mode = choice.mode, difficulty = choice.difficulty) {
	if (mode !== 'free') choice = { mode, difficulty };
	sim = createRaceSim(world, P, { mode, difficulty, seed: (Date.now() % 100000) + 1, ghost: mode === 'trial' ? store.get('ghost') : null, freeAt: mode === 'free' ? freeAt : null, weapons: mode === 'race' ? weapons : mode === 'free' && query.has('weapons'), playerP: carTuning(P, carId, account.levels(carId)), playerKeep: carKeep(carId, account.levels(carId)) });
	onTrack();
}
// the cars of the race that was just made, and the displays
function onTrack() {
	view0 = 'race'; nameTags.clear(); stepper.most = sim.net ? 180 : 12;
	if (auto) sim.player.driver = autoDriver();
	looks = sim.cars.map((car) => {
		const look = car.player ? playerLook : car.human ? peerLook(car) : rivalLooks[RIVALS.findIndex((r) => r.number === car.number)];
		return { car: look.car, flames: look.flames, show: createShow(), was: pick(car.c), sim: car };
	});
	for (const l of [...rivalLooks, ...peerLooks.values()]) l.car.visible = looks.some((q) => q.car === l.car);
	screens.close(); paused = false; doneAt = null; freshBest = false;
	raceHud.show(!shot); hud.show(true); itemHud.show(!!sim.items && !shot); touch.arms(sim.items ? sim.player : null); touch.show(touchFirst() && !shot);
	stepper.resync(performance.now()); frameSnap = true;
}
function toMenu() {
	net.leave(); offTrack(); view0 = 'title'; pendingNote = '';
	const all = store.get('best') ?? {}, shownBest = { trial: all.trial }; for (const k of ['easy', 'normal', 'hard']) shownBest[k] = all[k + (weapons ? 'Weapons' : '')];
	menus.title({ best: shownBest, choice, carName: carById(carId).name, onGarage: openGarage, weapons, onWeapons: (on) => { weapons = on; store.set('weapons', on); toMenu(); screens.layer.querySelector('button[data-mode=weapons]')?.focus(); }, onStart: begin, onSettings: openSettings, onControls: () => menus.controls({ onGo: toMenu, goText: 'Back' }), player: account.signedIn ? account.player : null, onOnline: () => openMeet(), onAccount: () => openAccount(toMenu) });
	if (qualityNote) { screens.el('p', 'note', screens.layer.querySelector('.panel'), qualityNote); }
}
function offTrack() {
	net.detach(); nameTags.clear();
	sim = null; paused = false; raceHud.show(false); hud.show(false); itemHud.show(false); itemLook.update(null); ghostLook.visible = false;
	for (const l of [...rivalLooks, ...peerLooks.values()]) l.car.visible = false;
	touch.show(false); parkCar();
}
// online: the portal, the race it starts, and the way back to it
const nameTags = createNameTags(ui), online = createOnlineMenus(screens), peerLooks = new Map();
// what is on the screen: title, meet, portal, garage, gear, account, race, results
let view0 = 'title', pendingNote = '';
const account = createAccount({ store });
// getRandomValues: also there on a phone that plays over the home network, where randomUUID is not
const netId = [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join('');
const net = createOnline({
	openRoom: query.get('room') === 'tabs' ? openTabRoom : openRoom, me: { id: netId, name: '', car: carId }, rivals: RIVALS,
	on: { change: () => { if (view0 === 'portal') openPortal(); prepareLooks(); }, start: startOnline, closed },
});
const home = () => (net.state ? openPortal() : pendingNote ? openMeet(pendingNote) : toMenu());
const CLOSED = { hostLeft: 'The host left, so the portal closed.', taken: 'That code is in use already. Choose another one.', noServer: 'No connection to the server. Check your internet and try again.', lost: 'The connection to the server was lost.' };
function closed(why) {
	pendingNote = CLOSED[why] ?? 'The portal closed.';
	if (view0 === 'results') return; // let them read it first
	openMeet(pendingNote);
}
// a car for each of the others, built while they wait in the portal and kept
const lookKey = (car, number) => `${carById(car).id}_${number}`;
function peerLook({ car, number }) {
	const key = lookKey(car, number); if (peerLooks.has(key)) return peerLooks.get(key);
	const look = buildPeerCar(race, { body: carById(car).id, number }, { logos, detail: Q.rival }); reflectStill(look.car, playerLook.env);
	renderer.compile(scene, camera); look.car.visible = false; peerLooks.set(key, look); return look;
}
let preparing = false;
function prepareLooks() {
	if (preparing || sim) return;
	const next = net.state?.players.find((p) => p.id !== netId && !peerLooks.has(lookKey(p.car, p.n))); if (!next) return;
	preparing = true; setTimeout(() => { preparing = false; if (sim) return; peerLook({ car: next.car, number: next.n }); prepareLooks(); }, 60);
}
function openMeet(note = '', code = '') {
	if (net.state) net.leave(); offTrack(); view0 = 'meet'; pendingNote = '';
	const mine = account.signedIn && account.player;
	online.meet({
		name: mine ? mine.name : cleanName(store.get('name') ?? ''), account: !!mine, note, code: code || store.get('code') || '', onBack: toMenu, onAccount: () => openAccount(() => openMeet('', code)),
		go(role, k, name) {
			if (!mine) store.set('name', name);
			if (k) store.set('code', k); else k = newCode();
			view0 = 'portal'; net.update({ name, car: carId }); net.open(role, k, store.get('portalSettings') ?? {});
		},
	});
}
function openPortal() {
	offTrack(); view0 = 'portal'; const st = net.state; if (!st) return;
	online.portal({
		st, me: netId, mine: net.mine, ready: net.ready, carName: (id) => carById(id).name, onCar: openGarage,
		onSet: (more) => { net.set(more); store.set('portalSettings', net.state.settings); }, onStart: () => net.startRace(), onLeave: () => { net.leave(); openMeet(); },
		async onCopy() {
			const u = new URL(location.href); u.search = ''; u.searchParams.set('portal', st.code); let ok = true;
			try { await navigator.clipboard.writeText(u.href); } catch { ok = false; }
			const b = screens.layer.querySelector('[data-mode=copy]'); if (b) b.textContent = ok ? 'Copied' : 'Could not copy';
		},
	});
}
function startOnline(spec) {
	const entrants = spec.entrants.map((e) => e.human ? { ...e, color: PAINT[e.number - 1] } : { ...RIVALS.find((r) => r.number === e.number) ?? RIVALS[0], id: e.id, human: false });
	const S = spec.settings, mine = account.levels(carId);
	sim = createRaceSim(world, P, { difficulty: S.difficulty, laps: S.laps, seed: spec.race, weapons: S.weapons, playerP: carTuning(P, carId, mine), playerKeep: carKeep(carId, mine), net: net.netFor({ ...spec, entrants }) });
	net.attach(sim); onTrack();
	if (net.direct.some((d) => !d)) hud.tip('No direct connection: the others may move less smoothly', 5);
}
// a tab that is hidden draws nothing, but the others still race against this car, and a host still drives the rivals
let behind = performance.now();
setInterval(() => {
	const now = performance.now(), gap = Math.min(2, (now - behind)/1000); behind = now;
	if (!document.hidden || !sim?.net) return;
	net.tick(); if (!sim || net.early) return;
	for (let i = 0; i < gap*120; i++) { sim.step(1/120, stepper.input); for (const e of sim.events) said(e); }
}, 250);
addEventListener('pagehide', () => net.leave());

function openAccount(back) {
	view0 = 'account';
	if (account.signedIn && account.player) return online.me({ player: account.player, onBack: back, onLogOut: () => { account.logOut(); back(); } });
	const show = (making) => online.account({ making, onSwitch: () => show(!making), onBack: back, async submit({ name, email, password }) { if (making) await account.signUp(name, email, password); else await account.logIn(email, password); if (view0 === 'account') back(); } });
	show(false);
}
function openGear(note = '') {
	view0 = 'gear'; const car = carById(carId);
	online.gear({ car, note: typeof note === 'string' ? note : '', player: account.signedIn ? account.player : null, levels: account.levels(carId), onBack: openGarage, onAccount: () => openAccount(openGear), async buy(part) { const r = await account.buy(car.id, part); if (view0 === 'gear') openGear(r.ok ? '' : r.why === 'points' ? 'Not enough points yet.' : 'This part is at its top level.'); } });
}
function showResults() {
	view0 = 'results'; const p = sim.player, counts = sim.mode === 'race' && p.finish !== null, mine = sim.results().find((r) => r.player);
	screens.results(sim, {
		onAgain: sim.net ? home : () => start(), onMenu: toMenu, again: sim.net ? 'Back to the portal' : undefined, menu: sim.net ? 'Leave the portal' : 'Menu',
		best: freshBest ? `New best lap: ${clock(p.best)}` : null, points: sim.mode !== 'race' ? null : { text: !counts ? 'You did not finish in time, so there are no points.' : account.signedIn ? 'Adding your points' : 'Log in from the menu to earn points for your races.' },
	});
	if (!counts || !account.signedIn) return;
	account.raceDone({ online: !!sim.net, people: sim.net ? sim.cars.filter((c) => c.human).length : 1, difficulty: sim.difficulty, laps: sim.laps, place: mine.place, cars: sim.cars.length, seconds: p.finish })
		.then((r) => screens.setPoints(r.why === 'day' ? `You have earned the most points a day allows. You have ${r.points}.` : r.gain ? `You earned ${r.gain} points. You have ${r.points}.` : `No points for this one. You have ${r.points}.`))
		.catch((e) => screens.setPoints(`Your points were not saved. ${e.message}`));
}
// the car on the grid behind the title
function parkCar() {
	const s = 74, [x, y, z] = world.road.at(s, -world.layout.lane/2);
	playerLook.car.position.set(x, y, z); playerLook.car.rotation.set(0, -world.road.heading(s), 0, 'YXZ');
	for (const f of playerLook.flames) f.power.value = 0;
}
function openGarage() {
	view0 = 'garage';
	menus.garage({
		cars: CARS, current: carId, onBack: () => { net.update({ car: carId }); home(); }, onGear: openGear,
		async pick(id) {
			if (id === carId) return;
			await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); // let the screen say it is building first
			playerLook.use(id); carId = id; store.set('car', id);
			scene.remove(ghostLook); ghostLook = buildGhost(scene, playerLook.body);
		},
	});
}
function openSettings() {
	menus.settings({
		values: { ...volumes, quality, reduced: motionSetting(), assist: P.assist ? 1 : 0, touchCorner: touchCorner() ? 1 : 0 },
		onChange(key, v) {
			if (key in volumes) { volumes[key] = v; sound.setVolume(key, v); store.set('volumes', volumes); }
			else if (key === 'quality') { store.set('quality', v); if (v !== quality) { const u = new URL(location.href); u.searchParams.delete('q'); location.replace(u); } }
			else if (key === 'reduced') { store.set('reduced', v); applyReduced(); }
			else if (key === 'assist') { P.assist = v; store.set('assist', v); }
			else if (key === 'touchCorner') store.set('touchCorner', v);
		},
		onBack: toMenu,
		onClearBest: () => { store.set('best', {}); store.set('ghost', null); },
	});
}
// first start: measure real frame time for a few seconds behind the title. If Medium is slow here, choose Low
let qualityNote = store.get('qualityNote');
if (qualityNote) store.set('qualityNote', null);
const firstMeasure = measureFirst ? { frames: 0, ms: 0, from: performance.now() + 1500 } : null;
function measure(now, dt) {
	if (!firstMeasure || firstMeasure.done || now < firstMeasure.from) return;
	firstMeasure.frames++; firstMeasure.ms += dt*1000;
	if (now - firstMeasure.from < 3000) return;
	firstMeasure.done = true;
	const avg = firstMeasure.ms/firstMeasure.frames;
	if (avg > 22 && quality !== 'low') {
		store.set('quality', 'low'); store.set('qualityNote', `Low quality was chosen because Medium drew a picture every ${avg.toFixed(0)} ms on this computer. You can change it in Settings.`);
		if (!sim) location.reload();
	} else store.set('quality', quality);
}
const pause = (on = !paused) => {
	if (!sim || sim.done) return;
	if (sim.net) { // online nobody can stop the race: the menu lies over it
		if (screens.open) { screens.close(); touch.show(touchFirst()); } else { touch.show(false); screens.raceMenu({ host: net.isHost, onResume: () => pause(), onLeave: toMenu }); }
		return;
	}
	paused = on; touch.show(!paused && touchFirst() && !shot);
	if (paused) screens.pause({ onResume: () => pause(false), onRestart: () => start(), onMenu: toMenu });
	else { screens.close(); stepper.resync(performance.now()); }
};

// what the race says, shown to the player
function saveBest() {
	if (sim.net) return false; // online races have their own lengths and rivals
	const key = bestKey(sim), best = { ...(store.get('best') ?? {}) }, mine = sim.player.best;
	if (mine && (!best[key] || mine < best[key])) { best[key] = mine; store.set('best', best); return true; }
	return false;
}
const near = (p) => { const c = sim.player.c; return Math.max(0, 1 - Math.hypot(p.x - c.x, p.z - c.z)/90)**1.5; }; // how loud something there is
let tipShown = !!store.get('seenLock');
const LOADED = { nitro: 'Nitro', missile: 'Missile loaded', mine: 'Mine loaded' };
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
		case 'pickup': itemLook.sparkle(e.box); if (mine) { hud.reward(LOADED[e.kind], .9); sound.arms('pickup'); } break;
		case 'locked': if (mine) { sound.arms('locked'); if (!tipShown) { tipShown = true; store.set('seenLock', true); hud.tip(touch.active ? 'Locked: tap Missile to fire' : 'Locked: press E to fire a missile', 4); } } break;
		case 'noLock': if (mine) { hud.reward('No lock', .8); sound.arms('empty'); } break;
		case 'empty': if (mine) { hud.reward(e.kind === 'mine' ? 'No mines' : 'No missiles', .8); sound.arms('empty'); } break;
		case 'missileFire': sound.arms('launch', mine ? 1 : near(e.car.c)); break;
		case 'mineFire': sound.arms('mine', mine ? 1 : near(e.car.c)); break;
		case 'missileDodged': if (mine) { hud.reward('Dodged', 1.1); sound.arms('dodged'); } else if (e.by.player) hud.reward('Missed', .9); break;
		case 'missileHit': case 'mineHit': {
			itemLook.boom(e.car.c.x, e.car.c.y, e.car.c.z); sound.arms('boom', mine ? 1 : Math.max(near(e.car.c), e.by.player ? .35 : 0));
			if (mine) { hud.reward(e.type === 'mineHit' ? 'Hit a mine' : `Hit by ${e.by.name}`, 1.2); if (!fx.reduced) fx.shake.amount = .22; } else if (e.by.player) hud.reward(`Hit ${e.car.name}`, 1.2);
			break;
		}
		case 'finish': if (sim.net && e.car.remote && e.car.human) hud.reward(`${e.car.name} finished`, 1.4); break;
		case 'gone': hud.reward(`${e.car.name} left the race`, 1.6); { const l = looks.find((q) => q.sim === e.car); if (l) l.car.visible = false; } break;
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
	input: { throttle: 0, brake: 0, slide: false, steer: 0, analog: false, drift: false, nitro: false, reset: false, corner: false, missile: false, mine: false },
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
		else if (e.code === 'KeyC' && !e.repeat && sim && !paused) nextCamera();
		else if (e.code === 'Escape') { if (sim?.done && screens.open) home(); else pause(); }
	},
});
const pad = gamepad();

// the picture
const cam = chaseCamera(camera, world.road, { barrier: world.surf.barrier });
// C or the pad's Y: chase, close behind, bonnet. The choice is kept for next time
cam.mode = store.get('camera') ?? 'chase';
function nextCamera() { cam.mode = CAMERAS[(CAMERAS.indexOf(cam.mode) + 1) % CAMERAS.length]; store.set('camera', cam.mode); raceHud.banner(CAMERA_NAMES[cam.mode], 1); }
let last = performance.now(), frame = 0, dark = 0;
const TUNNEL = ZONES.find((z) => z.name === 'Tunnel'), sky = scene.environmentIntensity, haze = race.haze.value;
const lerpAngle = (a, b, t) => a + wrapAngle(b - a)*t;
// for the browser console and the automated checks. run(): race time at full speed, the player driven by the auto driver
// hands: true leaves the player to the keys that are down
const run = (seconds, hands = false) => { if (!sim) return; if (!hands) sim.player.driver ??= autoDriver(); for (let i = 0; i < seconds*120 && !sim.done; i++) { for (const l of looks) l.was = pick(l.sim.c); sim.step(1/120, stepper.input); for (const e of sim.events) said(e); } stepper.resync(performance.now()); };
const cpu = { steps: 0, sim: 0, draw: 0, frames: 0 }; // milliseconds spent in this loop, for the frame time checks
// put the player at a metre (screenshots round the lap)
const teleport = (s, d = 0) => { if (!sim) return; Object.assign(sim.player.c, createCar(world, { s, d, v: 40/3.6 })); for (const l of looks) l.was = pick(l.sim.c); frameSnap = true; };
// all cars together near a metre, driving (frame time checks with four cars)
const pack = (s) => { if (!sim) return; sim.cars.forEach((car, i) => Object.assign(car.c, createCar(world, { s: s + 10 - i*8, d: (i % 2 ? 1 : -1)*world.layout.lane/2, v: 24 }))); for (const l of looks) l.was = pick(l.sim.c); frameSnap = true; };
// freeze: the picture stays still (driving and effects stop) while it keeps drawing, for before and after pictures
let frozen = false, view = null;
window.nest = { itemLook, net, account, startOnline, garage: playerLook, get carId() { return carId; }, fx, cpu, sound, touch, on: R.on, autopilot: () => { if (sim) sim.player.driver = autoDriver(); }, freeze: (on) => { frozen = on; }, view: (fn) => { view = fn; }, cam, teleport, pack, quality, full, get sim() { return sim; }, get c() { return sim?.player.c; }, P, world, stepper, start, toMenu, run, renderer, scene, camera, circuit, scenery: scenery.counts };
// prepare everything the first race needs while the loading screen is up, so nothing is built or compiled mid race:
// the racing line and speed plan, every shader (rivals, ghost, nitro flames, effects shown for a moment), every texture
prepareRace(world, P);
sound.prepare();
{
	const hidden = [];
	for (const o of [...rivalLooks.map((l) => l.car), ghostLook, itemLook.group]) if (!o.visible) { o.visible = true; hidden.push(o); }
	fx.show(true);
	renderer.compile(scene, camera);
	const seen = new Set();
	scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && !seen.has(v)) { seen.add(v); renderer.initTexture(v); } });
	// and one real picture with everything in it, nothing left out for being off screen: on Windows the browser finishes
	// each shader only when it first draws with it, which froze the first race start for 0.15 s. The loading screen covers it
	const culled = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
	race.update(0); if (full) race.render(); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
	for (const o of culled) o.frustumCulled = true;
	for (const o of hidden) o.visible = false;
}
if (freeAt !== null) start('free'); else if (query.has('portal')) openMeet('', cleanCode(query.get('portal'))); else toMenu();
account.load().catch(() => {}).then(() => { if (view0 === 'title') toMenu(); }); // points may have changed on another device
renderer.setAnimationLoop((now) => {
	const t0 = performance.now();
	const dt = Math.min(.1, Math.max(.001, (now - last)/1000)); last = now;
	const p = pad.poll();
	if (p.values && p.changed && (!kb.held() || p.values.throttle || p.values.brake || p.values.steer)) { stopAuto(); stepper.push(now, (inp) => Object.assign(inp, p.values)); }
	if (screens.open && p.pressed.length) { if (screens.pad(p.pressed) || (p.pressed.includes(9) && paused)) { if (sim && (paused || (sim.net && !sim.done))) pause(false); else if (!sim || sim.done) home(); } }
	else if (p.pressed.includes(9)) pause();
	else if (p.pressed.includes(3) && sim && !paused) nextCamera();
	let steps = 0;
	if (sim?.net) net.tick(); // may end the race: the host is gone
	if (sim && !(sim.net && net.early) && !paused && !shot && !frozen) steps = stepper.advance(now); else stepper.resync(now);
	const t1 = performance.now();
	const a = shot ? 1 : stepper.alpha;
	const still = paused || frozen; // nothing on screen moves: paused, or frozen for a picture
	if (sim) {
		for (const l of looks) {
			const c = l.sim.c, w = l.was;
			const r = { ...c, x: w.x + (c.x - w.x)*a, y: w.y + (c.y - w.y)*a, z: w.z + (c.z - w.z)*a, thN: lerpAngle(w.thN, c.thN, a), thM: lerpAngle(w.thM, c.thM, a), v: w.v + (c.v - w.v)*a };
			l.r = r;
			updateShow(l.show, r, still ? 0 : dt, world.road);
			// struck: a hop and a wobble, for show. The car itself goes straight on
			const hop = sim.items ? (sim.items.t - l.sim.hitAt)/.7 : 1, up = hop > 0 && hop < 1 ? Math.sin(hop*Math.PI) : 0;
			l.car.position.set(r.x, r.y + up*.6, r.z);
			l.car.rotation.set(l.show.roll + up*Math.sin(hop*9)*.16, -r.thN, l.show.slope + l.show.pitch, 'YXZ');
			l.car.roll(still ? 0 : r.v*dt, -l.show.steerShow);
			for (const f of l.flames) f.power.value = c.power;
		}
		const me = looks.find((l) => l.sim.player);
		cam.update(me.r, P, frozen ? 0 : dt, frameSnap); frameSnap = false;
		if (view) view(camera, me.r, world.road); // a fixed camera for before and after pictures
		fx.update(looks.filter((l) => !l.sim.gone).map((l) => ({ c: l.sim.c, car: l.car, player: l.sim.player })), paused || shot || frozen ? 0 : dt);
		if (sim.net) nameTags.update(looks.filter((l) => l.sim.remote && l.sim.human && !l.sim.gone).map((l) => ({ key: l.sim.number, name: l.sim.name, at: l.r })), camera, innerWidth, innerHeight);
		itemLook.update(sim.items, sim.player, still ? 0 : dt);
		if (!paused && !frozen) sound.update(sim.player.c, stepper.input, sim, dt);
		sound.hush(paused || shot);
		sound.music.set(shot ? 'off' : paused ? 'pause' : 'race');
		if (!frozen) fx.applyShake(camera);
		rush.style.opacity = reduced ? 0 : (sim.player.c.power*.85).toFixed(3);
		hud.update(sim.player.c, dt);
		raceHud.update(sim, dt);
		if (sim.items) {
			const mine = sim.player; itemHud.update(sim.items, mine, mine.lock && looks.find((l) => l.sim === mine.lock)?.r, camera, innerWidth, innerHeight);
			touch.arms(mine); if (!still) sound.warn(sim.items.incoming(mine), dt);
		}
		debug.update(sim.player.c, { show: me.show, length: world.road.length, zone: world.surf.zoneAt(sim.player.c.s).name, steps }, dt);
		// the ghost of the best lap
		const pose = sim.mode === 'trial' && sim.state === 'racing' && sim.player.finish === null ? sim.ghostAt(sim.raceT - sim.player.lapStart) : null;
		ghostLook.visible = !!pose;
		if (pose) { ghostLook.position.set(pose.x, pose.y, pose.z); ghostLook.rotation.set(0, -pose.th, 0, 'YXZ'); }
		if (doneAt !== null && performance.now() - doneAt > 1200 && view0 === 'race' && (sim.net || !screens.open)) {
			hud.show(false); raceHud.show(false); itemHud.show(false);
			showResults();
		}
	} else {
		// behind the title: the camera circles slowly round the parked car
		const t = now/1000*.12 + 2.2, c = playerLook.car.position;
		camera.position.set(c.x + Math.cos(t)*8.5, c.y + 2, c.z + Math.sin(t)*8.5);
		// look a little to the car's left on screen, so it sits in the right half, clear of the menu
		const rx = Math.sin(t), rz = -Math.cos(t);
		camera.lookAt(c.x - rx*2.6, c.y + .8, c.z - rz*2.6);
		if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
		measure(now, dt);
		sound.hush(true); // quiet behind the title, apart from the title song
		sound.music.set(shot ? 'off' : 'title');
	}
	// the tunnel: darker and dustier inside, faded over about 0.3 s, always back to the old values outside
	const inTunnel = sim ? (() => { const s = world.road.locate(camera.position.x, camera.position.z, sim.player.c.s - 6).s; return s > TUNNEL.from - 3 && s < TUNNEL.to - 6 ? 1 : 0; })() : 0;
	dark += (inTunnel - dark)*(1 - Math.exp(-dt/.3*3));
	scene.environmentIntensity = sky*(1 - dark*.75); race.haze.value = haze + dark*.003; // a little dustier: thicker turned the exit into a white wall that hid the road
	race.update(still || !sim ? 0 : dt);
	const t2 = performance.now();
	if (full) race.render(); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
	cpu.frames++; cpu.steps += steps; cpu.sim += t1 - t0; cpu.draw += performance.now() - t2;
	if (frame++ === 1) { loadFill.style.width = '100%'; loadText.textContent = 'Ready'; loading.classList.add('done'); setTimeout(() => { loading.hidden = true; }, 380); window.nestLoaded = true; }
	if (shot && frame === 12) window.nestShotReady = true;
});
