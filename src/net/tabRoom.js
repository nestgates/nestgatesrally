// The same room between tabs of one browser, without a server: for the automated checks (?room=tabs)
export function openRoom(name, id, { on, left }) {
	const ch = new BroadcastChannel(`nestRally.${name}`);
	ch.onmessage = ({ data: [type, data] }) => { if (type === 'left') left(data); else on(type, data); };
	const bye = () => { try { ch.postMessage(['left', id]); ch.close(); } catch { /* already closed */ } };
	addEventListener('pagehide', bye);
	return Promise.resolve({ ok: true, send: (type, data) => ch.postMessage([type, JSON.parse(JSON.stringify(data))]), close: () => { removeEventListener('pagehide', bye); bye(); } });
}
