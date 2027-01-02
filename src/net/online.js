// An online race from the portal to the results: joins the room, keeps the links, shares one clock, and passes the cars'
// positions and the things that must not be lost between the race here (raceSim) and the others.
import { createPortal } from './portal.js';
import { createLinks } from './links.js';

export const RATE = 1/20, SLOW_RATE = 1/4, SILENT = 9; // seconds between positions, directly and through the room; a player this long silent is gone

// openRoom: realtime.js or tabRoom.js. me: { id, name, car }. rivals: the computer rivals. now(): seconds.
// on: { change(state), start(spec), closed(why) }. Peer: null in tests
export function createOnline({ openRoom, me, rivals, on, now = () => performance.now()/1000, rnd = Math.random, Peer, makeLinks = createLinks }) {
	let room = null, portal = null, links = null, timer = null, sim = null, spec = null, heard = new Map(), nextSend = 0, offset = 0, pings = [], over = false, token = 0, lastTurn = -1;
	const hostId = () => portal.state.hostId, isHost = () => portal?.state.role === 'host';
	const seats = () => portal.state.players.filter((p) => p.id !== me.id).map((p) => p.id);
	const clock = () => now() + offset; // the host's clock
	const fromPeer = (from, m) => {
		if (!m || !portal) return;
		if (isHost() ? !portal.state.players.some((p) => p.id === from) : from !== hostId()) return; // only people in this race
		heard.set(from, now());
		if (m.k === 'ping') links.send(from, { k: 'pong', t: m.t, h: now() }, false);
		else if (m.k === 'pong') { const rtt = now() - m.t; pings.push([rtt, m.h + rtt/2 - now()]); if (pings.length > 12) pings.shift(); if (sim?.state !== 'racing') offset = pings.reduce((a, b) => b[0] < a[0] ? b : a)[1]; }
		else if (!sim || m.r !== spec?.race) return;
		else if (m.k === 's') { for (const [t, cars] of Array.isArray(m.p) ? m.p.slice(0, 8) : []) { const own = allowed(from, cars); sim.hear(t, own); if (isHost() && own.length && !(latest.get(from)?.[0] > t)) latest.set(from, [t, own]); } }
		else if (!isHost() || owns(from, m)) { (sim.waiting ??= []).push(m); if (isHost()) for (const id of seats()) if (id !== from) links.send(id, m, true); }
	};
	// a player speaks for their own car only; the host passes the computer rivals and everybody on
	const indexOf = (id) => spec.entrants.findIndex((e) => e.id === id);
	const allowed = (from, list) => isHost() && Array.isArray(list) ? list.filter((q) => q?.[0] === indexOf(from)) : list;
	const owns = (from, m) => { const i = indexOf(from); return m.k === 'm' || m.k === 'n' ? m.o === i : m.k === 'l' ? true : ['f', 'b', 'e', 'x'].includes(m.k) && m.i === i; };
	const latest = new Map(); // the host keeps the newest position of each player and sends them on together with its own
	const gone = (id) => { latest.delete(id); if (!sim) return; const i = indexOf(id); if (i < 0 || sim.cars[i].gone) return; const m = { k: 'gone', i, r: spec.race }; (sim.waiting ??= []).push(m); if (isHost()) for (const o of seats()) if (o !== id) links.send(o, m, true); };
	const shut = (why) => { const was = portal; api.leave(); if (was) on.closed(why); };

	const api = {
		get state() { return portal?.state ?? null; }, get mine() { return portal?.mine ?? null; }, get ready() { return !!portal?.ready; }, get isHost() { return isHost(); },
		get direct() { return portal ? (isHost() ? seats() : [hostId()]).map((id) => links.direct(id)) : []; },
		get clock() { return clock(); },
		async open(role, code, settings) {
			api.leave(); const mine = ++token; offset = 0; pings = []; heard.clear();
			const send = (type, data) => room?.send(type, data);
			links = makeLinks({ me: me.id, send, got: fromPeer, Peer });
			const p = portal = createPortal({ me, role, code, settings, send, changed: () => { if (portal === p) { if (p.state.phase === 'closed') shut(p.state.why); else on.change(p.state); } }, seat: (id) => links.offer(id), unseat: (id) => { gone(id); links.drop(id); }, start: (s) => { spec = s; if (!isHost() && !pings.length) offset = s.now - now(); // no ping yet: close enough, corrected before the lights go out
				 over = false; heard = new Map(s.entrants.filter((e) => e.human).map((e) => [e.id, now() + 6])); latest.clear(); on.start(s); } });
			on.change(p.state);
			let opened; try {
				opened = await openRoom(`portal:${code}`, me.id, { on: (type, d) => { if (portal !== p) return; if (type === 'sig') { if (d?.from && (isHost() ? p.state.players.some((q) => q.id === d.from) : !hostId() || d.from === hostId())) links.signal(d); } else if (type === 'rel') { if (d?.to === me.id || d?.to === '*') fromPeer(d.from, d.m); } else p.hear(type, d); },
					// a player whose line to the server drops for a moment keeps racing while the direct one holds
					left: (id) => { if (portal === p && !(sim && !sim.done && links.direct(id))) p.left(id); }, back: () => { if (portal === p) p.back(); }, lost: () => { if (portal === p) shut('lost'); } });
			} catch { if (mine === token) shut('noServer'); return; }
			if (mine !== token) { opened.close(); return; }
			room = opened; p.begin();
			if (role === 'host') setTimeout(() => p.opened(), 1200);
			timer = setInterval(() => { p.tick(); if (!isHost() && hostId() && p.mine === 'player') links.send(hostId(), { k: 'ping', t: now() }, false); }, 1500);
		},
		set: (more) => portal?.set(more), update: (more) => { Object.assign(me, more); portal?.update(more); },
		startRace: () => portal?.start(rivals, { now: now(), rnd }),
		// the race made from a spec: what raceSim needs to know about the network
		netFor(s) { return { entrants: s.entrants, me: s.entrants.findIndex((e) => e.id === me.id), host: isHost(), goAt: s.goAt, tell: (m) => { m.r = s.race; if (isHost()) for (const id of seats()) links.send(id, m, true); else if (portal) links.send(hostId(), m, true); } }; },
		attach(s) { sim = s; nextSend = 0; },
		// the race has left the screen. Before a race is attached this must do nothing: it would open the portal again
		detach() { if (!sim) return; sim = null; if (isHost()) portal?.over(); },
		// the race has been made, but its first light is still to come: wait
		get early() { return !!spec && clock() < spec.at; },
		// every picture while a race is on
		tick() {
			if (!sim || !portal) return;
			sim.sync(clock() - spec.at);
			if (now() >= nextSend && sim.state === 'racing') {
				nextSend = now() + RATE; const part = [Math.round(sim.raceT*1000)/1000, sim.snapshot()];
				const turn = Math.floor(now()/SLOW_RATE), fresh = turn !== lastTurn; lastTurn = turn;
				const to = isHost() ? seats() : [hostId()], msg = { k: 's', r: spec.race, p: isHost() ? [part, ...latest.values()] : [part] };
				for (const id of to) if (links.direct(id)) links.send(id, msg, false);
				// through the room, one message for everybody who has no direct connection: the server allows only so many
				if (fresh && to.some((id) => !links.direct(id))) room.send('rel', { to: isHost() ? '*' : hostId(), from: me.id, m: msg });
			}
			for (const [id, t] of heard) if (id !== me.id && now() - t > SILENT && !sim.done) { if (isHost()) { heard.delete(id); portal.left(id); } else if (id === hostId()) { shut('hostLeft'); return; } }
			if (sim.done && !over) { over = true; if (isHost()) portal.over(); }
		},
		leave() { token++; clearInterval(timer); portal?.leave(); const r = room; room = null; portal = null; sim = null; links?.close(); links = null; r?.close(); },
	};
	return api;
}
