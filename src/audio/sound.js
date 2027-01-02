// All sound is made here, in code, with Web Audio: no recordings, no music. The engine follows revs (automatic gears)
// and load, tyres follow surface and slip, the wind grows with speed, nitro is a deep whoosh, the barrier scrape
// follows every contact and grows in the outer barrier slowdown, impacts thud, the countdown beeps.
// Audio may only start after a tap or a key, so nothing is made until unlock() is called from one.
const { min, max, abs, PI } = Math;

// five automatic gears: top speed of each in m/s. Gear changes are only for the sound
const GEARS = [13, 22, 31, 41, 70];
export function revs(v, throttle) {
	const s = abs(v); let lo = 0, g = 0;
	while (g < GEARS.length - 1 && s > GEARS[g]) { lo = GEARS[g]; g++; }
	const t = min(1, (s - lo*.72)/(GEARS[g] - lo*.72));
	return { gear: g + 1, rpm: 1100 + max(0, t)*5600 + throttle*350 };
}

function noiseBuffer(ctx, seconds = 2) {
	const b = ctx.createBuffer(1, ctx.sampleRate*seconds, ctx.sampleRate), d = b.getChannelData(0);
	let brown = 0;
	for (let i = 0; i < d.length; i++) { const w = Math.random()*2 - 1; brown = (brown + .02*w)/1.02; d[i] = w*.6 + brown*2.4; }
	return b;
}

import { createMusic } from './music.js';

// volumes: master, engine, effects, music (0 to 1). base: where the music folder is
export function createSound({ volumes = { master: .8, engine: .5, effects: .55, music: .7 }, base = './' } = {}) {
	let ctx = null, n = null; // n: the nodes, made on unlock
	const vol = { ...volumes };
	const music = createMusic({ base }); music.setVolume(vol.music ?? .7); music.setMaster(vol.master ?? .8);
	const aim = {}; // the level each part is heading for, for the checks
	const glide = (param, value, time = .05, name) => { if (name) aim[name] = value; if (ctx) param.setTargetAtTime(value, ctx.currentTime, time); };

	function build() {
		const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
		ctx = new AC();
		const noise = noiseBuffer(ctx);
		const loop = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random()*1.5); return s; };
		const gain = (v = 0, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
		const filter = (type, f, q = 1, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
		const master = gain(hushed ? 0 : vol.master, null), comp = ctx.createDynamicsCompressor();
		master.connect(comp); comp.connect(ctx.destination);
		const engineBus = gain(vol.engine, master), fxBus = gain(vol.effects, master);
		// the engine: a buzzy saw, a square an octave down, shaped and filtered; the filter opens with load
		const eOut = gain(0, engineBus), eTone = filter('lowpass', 900, 2.5, eOut), shaper = ctx.createWaveShaper();
		const curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i/128 - 1; curve[i] = Math.tanh(x*2.2); }
		shaper.curve = curve; shaper.connect(eTone);
		const saw = ctx.createOscillator(), sq = ctx.createOscillator(), hi = ctx.createOscillator();
		saw.type = 'sawtooth'; sq.type = 'square'; hi.type = 'sawtooth';
		const sawG = gain(.5, shaper), sqG = gain(.3, shaper), hiG = gain(0, eTone);
		saw.connect(sawG); sq.connect(sqG); hi.connect(hiG);
		for (const o of [saw, sq, hi]) o.start();
		// tyres: asphalt squeal (narrow band), dirt and gravel crunch (low noise)
		const squeal = gain(0, fxBus), squealF = filter('bandpass', 1500, 9, squeal); loop().connect(squealF);
		const crunch = gain(0, fxBus), crunchF = filter('lowpass', 700, .7, crunch); loop().connect(crunchF);
		const roll = gain(0, fxBus), rollF = filter('lowpass', 220, .5, roll); loop().connect(rollF);
		// wind: grows with speed
		const wind = gain(0, fxBus), windF = filter('bandpass', 500, .4, wind); loop().connect(windF);
		// nitro: a deep whoosh and a rumble
		const whoosh = gain(0, fxBus), whooshF = filter('bandpass', 260, 1.2, whoosh); loop().connect(whooshF);
		// the barrier scrape: a bright grind with a rough low part, and a rattle that chops it
		const scrape = gain(0, fxBus), scrapeF = filter('bandpass', 2600, 1.6, scrape); loop().connect(scrapeF);
		const grind = gain(0, fxBus), grindF = filter('lowpass', 420, 1.2, grind); loop().connect(grindF);
		const chop = ctx.createOscillator(), chopG = gain(.45); chop.frequency.value = 23; chop.connect(chopG); chopG.connect(scrape.gain); chop.start();
		music.attach(ctx);
		n = { master, engineBus, fxBus, eOut, eTone, saw, sq, hi, hiG, squeal, squealF, crunch, crunchF, roll, wind, windF, whoosh, whooshF, scrape, scrapeF, grind, chop, noise };
	}

	// one short sound: a beep, a thud
	function beep(freq, seconds, level = .25) {
		aim.beeps = (aim.beeps ?? 0) + 1;
		if (!ctx) return;
		const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
		o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .01); g.gain.setTargetAtTime(0, t + seconds*.6, seconds*.25);
		o.connect(g); g.connect(n.fxBus); o.start(t); o.stop(t + seconds*2);
	}
	function thud(strength) {
		aim.thuds = (aim.thuds ?? 0) + 1;
		if (!ctx) return;
		const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.createBufferSource(), sg = ctx.createGain(), f = ctx.createBiquadFilter();
		o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + .25);
		const k = min(1, strength); g.gain.setValueAtTime(.55*k, t); g.gain.setTargetAtTime(0, t + .04, .08);
		s.buffer = n.noise; f.type = 'lowpass'; f.frequency.value = 1400; sg.gain.setValueAtTime(.4*k, t); sg.gain.setTargetAtTime(0, t + .02, .05);
		o.connect(g); g.connect(n.fxBus); s.connect(f); f.connect(sg); sg.connect(n.fxBus);
		o.start(t); o.stop(t + .6); s.start(t, Math.random()); s.stop(t + .4);
	}

	// weapons: a rush of air for a launch. level follows how near it is
	function rushOf(level, from, to, seconds) {
		if (!ctx) return;
		const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
		s.buffer = n.noise; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + seconds);
		g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .03); g.gain.setTargetAtTime(0, t + seconds*.4, seconds*.25);
		s.connect(f); f.connect(g); g.connect(n.fxBus); s.start(t, Math.random()); s.stop(t + seconds*2);
	}
	let warnT = 0;
	const arms = {
		pickup: () => { beep(660, .07, .16); setTimeout(() => beep(990, .1, .16), 70); },
		locked: () => beep(1240, .05, .12), empty: () => beep(190, .09, .16),
		launch: (near = 1) => rushOf(.7*near, 500, 2400, .6), mine: (near = 1) => { rushOf(.4*near, 900, 300, .25); },
		boom: (near = 1) => { thud(1.5*near); rushOf(.9*near, 700, 90, .7); }, dodged: () => { beep(780, .08, .16); setTimeout(() => beep(1170, .14, .16), 80); },
	};

	let hushed = false, wasContact = false, wasLights = 0, wasState = '', shift = 0, gearWas = 1;
	return {
		get started() { return !!ctx && ctx.state === 'running'; },
		get context() { return ctx; },
		// during loading: make the sound now, silent until a tap or a key starts it (building it at the first tap took 0.05 s)
		prepare() { if (!ctx) build(); },
		// from a tap or a key: make the sound if it is not made yet, and start it
		unlock() { if (!ctx) build(); if (ctx?.state === 'suspended') ctx.resume(); music.resume(); },
		// the songs: title, race, pause or off (see music.js)
		music,
		setVolume(which, value) {
			vol[which] = value;
			if (which === 'music') { music.setVolume(value); return; }
			if (which === 'master') music.setMaster(value);
			if (n && !(which === 'master' && hushed)) glide(n[which === 'master' ? 'master' : which === 'engine' ? 'engineBus' : 'fxBus'].gain, value, .03); },
		// quiet while paused or in menus, without stopping anything
		hush(on) { if (on === hushed) return; hushed = on; aim.hushed = on; if (n) glide(n.master.gain, on ? 0 : vol.master, .08); },
		// every picture. c: the player car state; input: what the player holds; sim: the race (lights, state)
		update(c, input, sim, dt) {
			if (!n || !c || ctx.state !== 'running') return;
			const v = abs(c.v), thr = max(input.throttle ?? 0, c.burning ? 1 : 0), slip = abs(((c.thN - c.thM + PI*3) % (PI*2)) - PI);
			// the engine
			const r = revs(v, thr);
			if (r.gear !== gearWas) { shift = r.gear > gearWas ? .12 : 0; gearWas = r.gear; }
			shift = max(0, shift - dt);
			const rpm = r.rpm*(shift > 0 ? .8 : 1), f = rpm/30;
			glide(n.saw.frequency, f, .03); glide(n.sq.frequency, f/2, .03); glide(n.hi.frequency, f*2.01, .03);
			const load = shift > 0 ? .3 : thr;
			glide(n.eTone.frequency, 500 + load*1600 + rpm*.12 + c.power*900, .05);
			glide(n.eOut.gain, .1 + load*.16 + c.power*.1, .06, 'engine');
			glide(n.hiG.gain, c.power*.12, .1);
			// tyres by surface and slip
			const sliding = c.drifting || slip > .12, slideK = sliding ? min(1, (slip - .05)*3)*min(1, v/14) : 0;
			const on = (s) => c.surface === s ? 1 : 0;
			glide(n.squeal.gain, on('asphalt')*max(0, slideK)*.09, .05, 'squeal'); glide(n.squealF.frequency, 1300 + slip*900, .1);
			glide(n.crunch.gain, (on('dirt') + on('grass')*.5)*min(1, v/20)*(.06 + max(0, slideK)*.18), .06, 'gravel');
			glide(n.roll.gain, min(1, v/30)*.12, .1);
			glide(n.wind.gain, min(1, (v/60)**2)*.16, .2, 'wind'); glide(n.windF.frequency, 300 + v*14, .2);
			// nitro
			glide(n.whoosh.gain, c.power*.4, c.power > .05 ? .08 : .25, 'nitro'); glide(n.whooshF.frequency, 180 + c.power*260, .15);
			// the barrier: every contact scrapes, the outer barrier slowdown grinds much harder
			const strong = c.wallSlowing ? 1 : 0, touch = c.contact ? 1 : 0;
			glide(n.scrape.gain, touch*(.16 + strong*.3)*min(1.2, .35 + v/25), touch ? .01 : .06, 'scrape');
			glide(n.grind.gain, (touch*.1 + strong*(touch ? .5 : .22))*min(1.2, .4 + v/25), touch ? .01 : .08, 'grind');
			glide(n.scrapeF.frequency, 1700 + v*45 - strong*500, .05);
			if (c.contact && !wasContact) thud(.35 + v/30);
			wasContact = c.contact;
			// countdown: a beep for each light, a higher one for go
			if (sim) {
				if (sim.state === 'countdown' && sim.lights > wasLights) beep(440, .16);
				if (sim.state === 'racing' && wasState === 'countdown') beep(880, .45, .3);
				wasLights = sim.state === 'countdown' ? sim.lights : 0; wasState = sim.state;
			}
		},
		// weapons: pickup, locked, empty, launch, mine, boom, dodged. near: 0 to 1
		arms(what, near = 1) { aim[what] = (aim[what] ?? 0) + 1; if (near > .03) arms[what]?.(min(1, near)); },
		// a missile on its way to the player: beeps that come faster as it nears, higher when it is time to dodge
		warn(missile, dt) { if (!missile || missile.lost) { warnT = 0; return; } if ((warnT -= dt) <= 0) { beep(missile.open ? 1560 : 1040, .05, .2); warnT = missile.open ? .1 : .3; } },
		// what each part is doing now, for the checks
		levels() { return n ? { ...aim, state: ctx.state, music: { song: music.song, mode: music.mode, playing: music.playing, time: music.time, level: music.level, available: music.available } } : null; },
	};
}
