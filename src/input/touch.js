// Touch: steering on the left, large nitro and drift buttons on the right, plus brake. Throttle is automatic while
// touch is in use, and so is corner speed unless it is switched off in Settings. Every target is at least 56 px. In portrait the player is asked to turn the phone.
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent?.append(e); return e; };

export const touchFirst = () => matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');

// onChange(timeMs, values) like the keyboard; onPause() and onReset() for the two small buttons
export function touchControls(root, onChange, { onPause, corner = () => true } = {}) {
	const layer = el('div', 'touch', root); layer.hidden = true;
	const left = el('div', 'touchSide touchLeft', layer), right = el('div', 'touchSide touchRight', layer);
	const pads = {
		left: el('button', 'tBtn tSteer', left, '◀'), right: el('button', 'tBtn tSteer', left, '▶'),
		brake: el('button', 'tBtn tBrake', right, 'Brake'), drift: el('button', 'tBtn tDrift', right, 'Drift'), nitro: el('button', 'tBtn tNitro', right, 'Nitro'),
	};
	// missile and mine, above the others, only in a race with weapons. Each shows how many are loaded
	const arms = el('div', 'touchSide touchArms', layer); arms.hidden = true;
	pads.mine = el('button', 'tBtn tArm', arms, 'Mine'); pads.missile = el('button', 'tBtn tArm', arms, 'Missile');
	const armCount = { missile: el('span', 'tCount', pads.missile, '0'), mine: el('span', 'tCount', pads.mine, '0') };
	const top = el('div', 'touchTop', layer);
	const pause = el('button', 'tBtn tSmall', top, 'Pause'), reset = el('button', 'tBtn tSmall', top, 'Back on road');
	const turn = el('div', 'turnPhone', root, 'Turn your phone sideways to race'); turn.hidden = true;
	const held = new Set(), pointers = new Map(); // pointer id: the pad it is on
	const values = () => {
		const h = (k) => held.has(k);
		return { throttle: h('brake') ? 0 : 1, brake: h('brake') ? 1 : 0, slide: false, steer: (h('right') ? 1 : 0) - (h('left') ? 1 : 0), analog: false, drift: h('drift'), nitro: h('nitro'), reset: h('reset'), corner: corner(), missile: h('missile'), mine: h('mine'), source: 'touch' };
	};
	const send = (t) => onChange(t, values());
	const press = (name, e) => { e.preventDefault(); pointers.set(e.pointerId, name); held.add(name); e.currentTarget.classList.add('down'); send(e.timeStamp); };
	const release = (e) => {
		const name = pointers.get(e.pointerId); if (!name) return;
		pointers.delete(e.pointerId);
		if (![...pointers.values()].includes(name)) { held.delete(name); (name === 'reset' ? reset : pads[name]).classList.remove('down'); }
		send(e.timeStamp);
	};
	for (const [name, b] of [...Object.entries(pads), ['reset', reset]]) {
		b.type = 'button'; b.tabIndex = -1;
		b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks */ } press(name, e); });
		for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, release);
		b.addEventListener('contextmenu', (e) => e.preventDefault());
	}
	pause.type = 'button'; pause.addEventListener('click', () => onPause?.());
	let active = false;
	const fit = () => { turn.hidden = !active || innerWidth >= innerHeight; };
	addEventListener('resize', fit);
	return {
		get active() { return active; },
		// car: the player's race car with its weapons, or null in a race without them
		arms(car) { arms.hidden = !car; if (car) for (const k in armCount) { const n = String(car[k + 's']); if (armCount[k].textContent !== n) armCount[k].textContent = n; } },
		// shown while racing on a touch screen
		show(on) {
			active = on; layer.hidden = !on; document.body.classList.toggle('touchMode', on); fit();
			if (!on && held.size) { held.clear(); pointers.clear(); for (const b of layer.querySelectorAll('.down')) b.classList.remove('down'); send(performance.now()); }
			else if (on) send(performance.now()); // throttle on
		},
	};
}
