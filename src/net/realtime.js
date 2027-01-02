// A room on the server where everyone who knows its name hears everyone else. Supabase Realtime over a plain WebSocket, so
// no package is needed. A room is { send(type, data), on(type, data), left(id), close() }; src/net/tabRoom.js is the same
// between two tabs of one browser, for the checks.
import { SERVER } from './server.js';

// resolves when the room is joined. id: who we are; on, left, back (joined again after a break) and lost (gone for good) are set by the caller
export function openRoom(name, id, { on, left, back, lost }, { server = SERVER, Socket = WebSocket, wait = 8000 } = {}) {
	const topic = `realtime:${name}`, url = `${server.url.replace(/^http/, 'ws')}/realtime/v1/websocket?vsn=1.0.0&apikey=${encodeURIComponent(server.key)}`;
	let ws = null, ref = 0, closed = false, joined = false, before = false, beat = null, tries = 0, again = null;
	const push = (event, payload, to = topic) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: to, event, payload, ref: String(++ref), join_ref: '1' })); };
	const waiting = [];
	const room = {
		get ok() { return joined; },
		send(type, data) { if (joined) push('broadcast', { type: 'broadcast', event: type, payload: data }); else if (waiting.length < 20) waiting.push([type, data]); },
		close() { closed = true; joined = false; clearInterval(beat); clearTimeout(again); if (ws?.readyState === 1) push('phx_leave', {}); const w = ws; setTimeout(() => w?.close(), 200); },
	};
	return new Promise((done, fail) => {
		const late = setTimeout(() => { if (!joined) { room.close(); fail(new Error('The server did not answer')); } }, wait);
		const connect = () => {
			const mine = ws = new Socket(url);
			mine.onopen = () => {
				push('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: id, enabled: true }, private: false } });
				clearInterval(beat); beat = setInterval(() => push('heartbeat', {}, 'phoenix'), 20000);
			};
			mine.onmessage = (e) => {
				let m; try { m = JSON.parse(e.data); } catch { return; }
				if (m.topic !== topic || closed || mine !== ws) return;
				if (m.event === 'phx_reply' && !joined) {
					if (m.payload?.status !== 'ok') { mine.close(); return; }
					joined = true; tries = 0; clearTimeout(late); push('presence', { type: 'presence', event: 'track', payload: {} });
					for (const [type, data] of waiting.splice(0)) room.send(type, data);
					if (before) back?.(); before = true; done(room);
				} else if (m.event === 'broadcast') on(m.payload.event, m.payload.payload);
				else if (m.event === 'presence_diff') { for (const k in m.payload.leaves ?? {}) if (!(k in (m.payload.joins ?? {}))) left(k); }
			};
			mine.onclose = () => {
				if (closed || mine !== ws) return;
				const was = joined; joined = false; clearInterval(beat);
				if (++tries > 6) { closed = true; lost?.(); if (!was) fail(new Error('No connection')); return; }
				again = setTimeout(connect, [500, 1000, 2000, 4000, 8000][tries - 1] ?? 8000);
			};
		};
		connect();
	});
}
