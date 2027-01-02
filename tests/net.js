// A whole internet for tests: rooms, and links with delay, jitter and loss, on vitest's fake clock
import { random } from '../src/race/random.js';
export function fakeNet({ delay = 60, jitter = 30, loss = .05, direct = () => true, seed = 1 } = {}) {
	const rnd = random(seed), rooms = new Map(), peers = new Map(), stats = { room: 0, link: 0 };
	const openRoom = async (name, id, h) => {
		await new Promise((r) => setTimeout(r, 120));
		const all = rooms.get(name) ?? rooms.set(name, new Map()).get(name); all.set(id, h);
		const others = (fn) => { for (const [o, q] of all) if (o !== id) setTimeout(() => { if (all.get(o) === q) fn(q); }, delay); };
		return { ok: true, send(type, data) { stats.room++; const copy = JSON.stringify(data); others((q) => q.on(type, JSON.parse(copy))); }, close() { all.delete(id); others((q) => q.left(id)); } };
	};
	const makeLinks = ({ me, send: viaRoom, got }) => {
		peers.set(me, got); const up = new Set(), sureAt = new Map();
		const on = (id) => up.has(id) && peers.has(id);
		const api = {
			offer(id) { if (direct(me, id)) setTimeout(() => { up.add(id); peers.get(id)?.up(me); }, 300); }, signal() {}, direct: on,
			send(id, msg, sure) {
				if (!on(id)) return viaRoom('rel', { to: id, from: me, m: msg });
				stats.link++; if (!sure && rnd() < loss) return;
				const copy = JSON.stringify(msg); let at = performance.now() + delay + rnd()*jitter;
				if (sure) { at = Math.max(at, (sureAt.get(id) ?? 0) + .01); sureAt.set(id, at); }
				setTimeout(() => peers.get(id)?.(me, JSON.parse(copy)), at - performance.now());
			},
			drop(id) { up.delete(id); }, close() { up.clear(); peers.delete(me); },
		};
		got.up = (id) => up.add(id);
		return api;
	};
	return { openRoom, makeLinks, stats, rooms };
}
