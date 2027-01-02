// A portal: a code, a host, players, and a waiting list. The host's computer decides; the others show what it says.
// Pure rules over a room and links that are passed in, so whole portals run in tests.
export const SEATS = 4, LAPS = [1, 2, 3, 5, 10];
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // nothing that looks like something else
export const newCode = (rnd = Math.random) => Array.from({ length: 5 }, () => LETTERS[Math.floor(rnd()*LETTERS.length)]).join('');
// what people type: any case, spaces ignored, 3 to 10 letters and digits
export const cleanCode = (text) => String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
export const codeOk = (code) => /^[A-Z0-9]{3,10}$/.test(code);
// names are shown to others: one line, 16 characters, and no dashes, like the rest of the game
export const cleanName = (text) => [...String(text ?? '').replace(/[\p{C}\p{Pd}\u2212]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();

const DIFFICULTIES = ['easy', 'normal', 'hard'];
const cleanSettings = (s = {}) => ({ laps: LAPS.includes(s.laps) ? s.laps : 3, ai: s.ai !== false, difficulty: DIFFICULTIES.includes(s.difficulty) ? s.difficulty : 'normal', weapons: s.weapons !== false });
// a start as it came over the network: only what a race can be
const cleanStart = (d) => {
	const entrants = (Array.isArray(d.entrants) ? d.entrants : []).slice(0, SEATS).map((e) => ({ ...cleanPlayer(e), human: e.human === true, number: Number.isInteger(e.number) ? Math.min(99, Math.max(1, e.number)) : 9 }));
	const num = (v, a, b) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a;
	return { host: String(d.host), race: num(Math.floor(d.race), 0, 1e9), entrants, settings: cleanSettings(d.settings), at: Number.isFinite(d.at) ? d.at : 0, now: Number.isFinite(d.now) ? d.now : 0, goAt: num(d.goAt, 4, 8) };
};
const cleanPlayer = (p) => ({ id: String(p?.id ?? '').slice(0, 40), name: cleanName(p?.name) || 'Driver', car: String(p?.car ?? 'hatch').slice(0, 12), ...(p?.n >= 1 && p.n <= SEATS && Number.isInteger(p.n) ? { n: p.n } : {}) });

// me: { id, name, car }. role: host or guest. send(type, data): to the room. changed(): something to show.
// seat(id) and unseat(id): a player needs, or no longer needs, a link. start(spec): the race begins
export function createPortal({ me, role, code, send, changed = () => {}, seat = () => {}, unseat = () => {}, start = () => {}, settings = {} }) {
	const host = role === 'host';
	const st = { role, code, phase: host ? 'opening' : 'searching', hostId: host ? me.id : null, players: host ? [{ ...cleanPlayer(me), n: 1 }] : [], pending: [], settings: cleanSettings(settings), why: null, quiet: 0 };
	const say = () => { if (host && st.phase !== 'opening' && st.phase !== 'closed') send('portal', { host: me.id, phase: st.phase, players: st.players, pending: st.pending, settings: st.settings }); changed(); };
	const close = (why) => { if (st.phase === 'closed') return; st.phase = 'closed'; st.why = why; changed(); };
	// free seats go to the waiting list, first come first served
	const fill = () => { while (st.phase === 'lobby' && st.pending.length && st.players.length < SEATS) { const p = st.pending.shift(); p.n = [1, 2, 3, 4].find((n) => !st.players.some((q) => q.n === n)); st.players.push(p); // the number on the car, kept while they stay
		 seat(p.id); } };
	const hello = () => send('hello', cleanPlayer(me));
	const has = (id) => st.players.find((p) => p.id === id) ?? st.pending.find((p) => p.id === id);
	const api = {
		get state() { return st; },
		get mine() { return st.players.some((p) => p.id === me.id) ? 'player' : st.pending.some((p) => p.id === me.id) ? 'pending' : null; },
		// call once the room is joined. A host listens for a moment first: the code may be in use
		begin() { if (host) send('who', { id: me.id }); else hello(); },
		opened() { if (host && st.phase === 'opening') { st.phase = 'lobby'; fill(); say(); } },
		// every second and a half: a guest keeps searching until a host answers, and gives a host that lost its connection
		// a few seconds to come back
		tick() {
			if (host || st.phase === 'closed') return;
			if (st.phase === 'searching' || !api.mine) hello();
			if (st.quiet && ++st.quiet > 5) close('hostLeft');
		},
		// our own connection came back after a break
		back() { if (host) say(); else hello(); },
		hear(type, d) {
			if (st.phase === 'closed' || !d) return;
			if (host) {
				if (type === 'who' && d.id !== me.id && st.phase !== 'opening') say();
				// two hosts opening the same code in the same moment: one of them gives way
				else if (type === 'who' && d.id !== me.id && String(d.id) < me.id) close('taken');
				else if (type === 'who' && d.id !== me.id) send('who', { id: me.id });
				else if (type === 'portal' && d.host !== me.id) close('taken');
				else if (type === 'hello') {
					const p = cleanPlayer({ ...d, n: null }), old = has(p.id); if (!p.id || p.id === me.id) return;
					if (old) Object.assign(old, p); else { st.pending.push(p); if (st.pending.length > 20) st.pending.length = 20; fill(); }
					say();
				} else if (type === 'bye') api.left(d.id);
				return;
			}
			if (type === 'portal' && (!st.hostId || d.host === st.hostId)) {
				st.hostId = String(d.host); st.quiet = 0; st.phase = d.phase === 'racing' ? 'racing' : 'lobby';
				st.players = (d.players ?? []).slice(0, SEATS).map(cleanPlayer); st.pending = (d.pending ?? []).slice(0, 20).map(cleanPlayer); st.settings = cleanSettings(d.settings);
				changed();
			} else if (type === 'start' && d.host === st.hostId) { const spec = cleanStart(d); if (!spec.entrants.some((e) => e.id === me.id)) return; st.phase = 'racing'; changed(); start(spec); }
			else if (type === 'bye' && d.id === st.hostId) close('hostLeft');
		},
		// somebody's connection ended
		left(id) {
			if (!host) { if (id === st.hostId) st.quiet ||= 1; return; }
			const was = st.players.length + st.pending.length;
			st.players = st.players.filter((p) => p.id !== id || p.id === me.id); st.pending = st.pending.filter((p) => p.id !== id); unseat(id);
			if (st.players.length + st.pending.length !== was) { fill(); say(); }
		},
		set(more) { if (host) { st.settings = cleanSettings({ ...st.settings, ...more }); say(); } },
		update(more) { Object.assign(me, more); if (host) { Object.assign(st.players[0], cleanPlayer(me)); say(); } else if (st.phase !== 'closed') hello(); },
		// the host starts the race: everyone in a seat, and computer rivals in the free ones if they are wanted
		get ready() { return host && st.phase === 'lobby' && st.players.length + (st.settings.ai ? SEATS : 0) > 1; },
		start(rivals, { now, rnd = Math.random, lead = 2.5 }) {
			if (!api.ready) return null;
			const people = st.players.map((p) => ({ ...p, human: true, number: p.n }));
			for (let i = people.length - 1; i > 0; i--) { const j = Math.floor(rnd()*(i + 1)); [people[i], people[j]] = [people[j], people[i]]; } // places on the grid by lot
			const free = st.settings.ai ? SEATS - people.length : 0; // rivals start in front, as they do offline
			const entrants = [...rivals.slice(0, free).map((r) => ({ id: `rival${r.number}`, name: r.name, number: r.number, human: false })), ...people];
			const spec = { host: me.id, race: Math.floor(rnd()*1e9), entrants, settings: { ...st.settings }, now, at: now + lead, goAt: 5.5 + rnd() };
			st.phase = 'racing'; send('start', spec); say(); start(spec); return spec;
		},
		// the race is over: back to the lobby, and the waiting list moves up
		over() { if (host && st.phase === 'racing') { st.phase = 'lobby'; fill(); say(); } },
		leave() { if (st.phase !== 'closed') { send('bye', { id: me.id }); st.phase = 'closed'; st.why = 'left'; } },
	};
	return api;
}
