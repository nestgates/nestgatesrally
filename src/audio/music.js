// The owner's songs (public/music). The title plays UMUDIHO; races play the other six shuffled, the next one when a song
// ends, never the same one twice in a row. A song is fetched only when it starts, so the 18 MB never slow the loading.
// The music has its own volume and goes straight out, not through the compressor that holds the engine and effects
// together, so they do not make it pump. Browsers that cannot play AAC in m4a simply have no music.
export const TITLE_SONG = { name: 'UMUDIHO', file: 'umudiho.m4a' };
export const RACE_SONGS = [
	{ name: 'Rally Till The Finish', file: 'rallyTillTheFinish.m4a' },
	{ name: 'Rally Till The Finish II', file: 'rallyTillTheFinish2.m4a' },
	{ name: 'Hard Roads', file: 'hardRoads.m4a' },
	{ name: 'Rally with my Side', file: 'rallyWithMySide.m4a' },
	{ name: 'Wheels In Hills', file: 'wheelsInHills.m4a' },
	{ name: 'Wheels In Hills II', file: 'wheelsInHills2.m4a' },
];
const LEVEL = { title: 1, race: 1, pause: .35, off: 0 };
const FADE = .6; // seconds out before a song changes, and about as long back in

// a shuffled order with no song twice in a row, also across the join between two rounds
export function playOrder(count, random = Math.random, last = -1) {
	const order = [...Array(count).keys()];
	for (let i = count - 1; i > 0; i--) { const j = Math.floor(random()*(i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
	if (count > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
	return order;
}

export function createMusic({ base = './', random = Math.random } = {}) {
	let ctx = null, out = null, el = null, mode = 'off', volume = .7, master = .8, song = null, order = [], at = 0, lastRace = -1, timer = null, fails = 0;
	const can = typeof Audio !== 'undefined' && new Audio().canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '';
	const level = () => volume*master*LEVEL[mode];
	const glide = (v, t = .25) => { if (out) out.gain.setTargetAtTime(v, ctx.currentTime, t); };
	const nextRace = () => {
		if (at >= order.length) { order = playOrder(RACE_SONGS.length, random, lastRace); at = 0; }
		lastRace = order[at++]; return RACE_SONGS[lastRace];
	};
	// change to a song: fade out, swap, fade in. Same song: only the level changes
	const play = (next) => {
		if (!el) return;
		if (next === song) { glide(level()); if (el.paused && mode !== 'off') el.play().catch(() => {}); return; }
		song = next; clearTimeout(timer);
		const swap = () => {
			if (song !== next) return;
			if (!next) { el.pause(); return; }
			el.src = `${base}music/${next.file}`; el.currentTime = 0;
			el.play().then(() => { fails = 0; }).catch(() => {});
			glide(level(), FADE/2);
		};
		if (el.src && !el.paused) { glide(0, FADE/4); timer = setTimeout(swap, FADE*1000); } else swap();
	};
	const want = () => (mode === 'title' ? TITLE_SONG : mode === 'off' ? null : song && song !== TITLE_SONG ? song : nextRace());
	return {
		get available() { return can; },
		get song() { return song?.name ?? null; },
		get mode() { return mode; },
		get playing() { return !!el && !el.paused; },
		get time() { return el?.currentTime ?? 0; },
		get level() { return out ? out.gain.value : 0; },
		get element() { return el; }, // for the checks
		// the sound engine's context, after the first tap or key
		attach(context) {
			if (ctx || !can || !context) return;
			ctx = context; el = new Audio(); el.preload = 'auto';
			out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
			ctx.createMediaElementSource(el).connect(out);
			// a race song ends: the next one. A song that will not load is skipped, at most a few times in a row
			el.addEventListener('ended', () => { if (mode === 'race' || mode === 'pause') { song = null; play(nextRace()); } else if (mode === 'title') { el.currentTime = 0; el.play().catch(() => {}); } });
			el.addEventListener('error', () => { if (++fails > 3 || mode === 'off') return; if (mode === 'title') return; song = null; play(nextRace()); });
			const m = mode; mode = 'off'; this.set(m);
		},
		// title, race, pause or off. Cheap to call every picture: it only acts on a change
		set(m) {
			if (!(m in LEVEL) || (m === mode && (song || m === 'off'))) return;
			const was = mode; mode = m;
			if (!el) return;
			if (m === 'pause' && was === 'race') { glide(level()); return; }
			if (m === 'race' && was === 'pause') { glide(level()); return; }
			if (m === 'race' && was === 'title') song = null; // a new race: a new race song
			play(want());
		},
		// after the first tap or key: browsers refuse to play before one
		resume() { if (el && song && mode !== 'off' && el.paused) el.play().catch(() => {}); },
		setVolume(v) { volume = v; glide(level(), .05); },
		setMaster(v) { master = v; glide(level(), .05); },
	};
}
