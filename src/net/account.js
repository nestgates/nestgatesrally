// The player's account: name, points and upgrades on the server, and the session on this device. Signed in once, a device
// stays signed in until the player logs out. Plain fetch, no package.
import { SERVER } from './server.js';

// what can go wrong, in the player's words
export const WHY = {
	name: 'Type a name first.', email: 'That does not look like an email address.', password: 'The password needs at least 8 characters.',
	exists: 'There is already an account with this email. Log in instead.', wrong: 'The email or the password is wrong.', many: 'Too many tries. Wait a while and try again.',
	server: 'The server could not do that. Try again in a moment.', offline: 'No connection to the server. Check your internet and try again.', out: 'You were logged out. Log in again.',
};

// store: { get(key), set(key, value) }. changed(): the account changed
export function createAccount({ store, changed = () => {}, server = SERVER, fetch = (...a) => globalThis.fetch(...a), now = () => Date.now() }) {
	let session = store.get('session'), player = session ? store.get('player') : null, refreshing = null;
	const fail = (why) => Object.assign(new Error(WHY[why] ?? WHY.server), { why });
	const ask = async (path, { body, token, method = body ? 'POST' : 'GET' } = {}) => {
		let r; try { r = await fetch(server.url + path, { method, headers: { apikey: server.key, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000) }); } catch { throw fail('offline'); }
		const data = await r.json().catch(() => null);
		return { ok: r.ok, status: r.status, data };
	};
	const keep = (d) => { session = { access: d.access_token, refresh: d.refresh_token, until: now() + d.expires_in*1000, id: d.user.id }; store.set('session', session); };
	const forget = () => { session = null; player = null; store.set('session', null); store.set('player', null); changed(); };
	// a key that still works: a new one is asked for a minute before the old one ends. Only a clear no logs the player out
	const token = async () => {
		if (!session) throw fail('out');
		if (session.until - now() > 60000) return session.access;
		refreshing ??= (async () => {
			// another tab may have done it already
			const saved = store.get('session'); if (!saved) { forget(); throw fail('out'); }
			if (saved.refresh !== session.refresh && saved.until - now() > 60000) { session = saved; return session.access; }
			const r = await ask('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: saved.refresh } });
			if (r.ok) { keep(r.data); return session.access; }
			if (r.status === 400 || r.status === 401 || r.status === 403) { forget(); throw fail('out'); }
			throw fail('server');
		})().finally(() => { refreshing = null; });
		return refreshing;
	};
	const call = async (path, body) => {
		const who = session?.id, r = await ask(path, { body, token: await token() });
		if (r.status === 401) { if (session) session.until = 0; const again = await ask(path, { body, token: await token() }); if (!again.ok) throw fail('server'); return again.data; }
		if (!r.ok || session?.id !== who) throw fail('server');
		return r.data;
	};
	const save = (more) => { player = { ...player, ...more }; store.set('player', player); changed(); };
	const api = {
		get signedIn() { return !!session; },
		get player() { return player; }, // { name, points, earned, races, wins, upgrades: { car: { part: level } } }
		levels: (car) => player?.upgrades?.[car] ?? {},
		async load() {
			if (!session) return null;
			const [rows, ups] = await Promise.all([call('/rest/v1/players?select=name,points,earned,races,wins'), call('/rest/v1/upgrades?select=car,part,level')]);
			if (!rows?.[0]) throw fail('server');
			const upgrades = {}; for (const u of ups) (upgrades[u.car] ??= {})[u.part] = u.level;
			save({ ...rows[0], upgrades }); return player;
		},
		async logIn(email, password) {
			const r = await ask('/auth/v1/token?grant_type=password', { body: { email: String(email).trim().toLowerCase(), password } });
			if (!r.ok) throw fail(r.status === 429 ? 'many' : r.status < 500 ? 'wrong' : 'server');
			keep(r.data); try { return await api.load(); } catch (e) { forget(); throw e; }
		},
		async signUp(name, email, password) {
			const r = await ask('/functions/v1/signup', { body: { name, email, password } });
			if (!r.ok) throw fail(r.data?.why ?? (r.status === 429 ? 'many' : 'server'));
			return api.logIn(email, password);
		},
		async logOut() { const was = session; forget(); if (was) await ask('/auth/v1/logout?scope=local', { body: {}, token: was.access }).catch(() => {}); },
		// race: { online, people, difficulty, laps, place, cars, seconds }. Returns { gain, points, why }
		async raceDone(race) {
			const r = await call('/rest/v1/rpc/finish_race', { p_online: race.online, p_people: race.people, p_difficulty: race.difficulty, p_laps: race.laps, p_place: race.place, p_cars: race.cars, p_seconds: Math.round(race.seconds*100)/100 });
			save({ points: r.points, earned: (player?.earned ?? 0) + r.gain }); return r;
		},
		async buy(car, part) {
			const r = await call('/rest/v1/rpc/buy_upgrade', { p_car: car, p_part: part });
			save({ points: r.points, upgrades: { ...player.upgrades, [car]: { ...api.levels(car), [part]: r.level } } }); return r;
		},
	};
	return api;
}
