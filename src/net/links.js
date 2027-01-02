// Direct connections between the host and each player (WebRTC), so a race does not pass through a server. The room only
// carries the introductions. Where two networks refuse a direct connection, the room carries the race too, less often.
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

// me, room. got(from, msg). Returns { offer(id), drop(id), send(id, msg, sure), direct(id), signal(msg), close() }
export function createLinks({ me, send: roomSend, got, Peer = globalThis.RTCPeerConnection }) {
	const all = new Map();
	const make = (id) => {
		drop(id);
		const link = { id, pc: null, fast: null, sure: null, ready: false, ice: [] }; all.set(id, link);
		if (!Peer) return link;
		const pc = link.pc = new Peer({ iceServers: ICE });
		pc.onicecandidate = (e) => { if (e.candidate) roomSend('sig', { to: id, from: me, ice: e.candidate.toJSON() }); };
		pc.ondatachannel = (e) => wire(link, e.channel);
		pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) link.ready = false; };
		return link;
	};
	const wire = (link, ch) => {
		link[ch.label === 'fast' ? 'fast' : 'sure'] = ch;
		const check = () => { link.ready = link.fast?.readyState === 'open' && link.sure?.readyState === 'open'; };
		ch.onopen = check; ch.onclose = check;
		ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } got(link.id, m); };
	};
	const drop = (id) => { const l = all.get(id); if (!l) return; all.delete(id); l.ready = false; try { l.pc?.close(); } catch { /* gone */ } };
	const flush = async (link) => { for (const c of link.ice.splice(0)) await link.pc.addIceCandidate(c).catch(() => {}); };
	return {
		async offer(id) {
			const link = make(id); if (!link.pc) return;
			wire(link, link.pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 })); wire(link, link.pc.createDataChannel('sure'));
			try { await link.pc.setLocalDescription(await link.pc.createOffer()); roomSend('sig', { to: id, from: me, sdp: link.pc.localDescription.toJSON() }); } catch { /* the room carries it */ }
		},
		// an introduction from the room
		async signal(m) {
			if (m.to !== me) return;
			try {
				if (m.sdp?.type === 'offer') {
					const link = make(m.from); if (!link.pc) return;
					await link.pc.setRemoteDescription(m.sdp); await link.pc.setLocalDescription(await link.pc.createAnswer());
					roomSend('sig', { to: m.from, from: me, sdp: link.pc.localDescription.toJSON() }); await flush(link);
				} else if (m.sdp) { const link = all.get(m.from); if (link?.pc) { await link.pc.setRemoteDescription(m.sdp); await flush(link); } }
				else if (m.ice) { const link = all.get(m.from); if (!link?.pc) return; if (link.pc.remoteDescription) await link.pc.addIceCandidate(m.ice); else link.ice.push(m.ice); }
			} catch { /* a broken introduction: the room carries the race */ }
		},
		direct: (id) => !!all.get(id)?.ready,
		// sure: must arrive, in order. Otherwise the newest matters and a lost one is not sent again
		send(id, msg, sure) {
			const l = all.get(id);
			if (l?.ready) { const ch = sure ? l.sure : l.fast; if (sure || ch.bufferedAmount < 20000) { try { ch.send(JSON.stringify(msg)); } catch { l.ready = false; } } return; }
			roomSend('rel', { to: id, from: me, m: msg });
		},
		drop, close() { for (const id of [...all.keys()]) drop(id); },
	};
}
