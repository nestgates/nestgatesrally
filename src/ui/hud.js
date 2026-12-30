// The race display for Phase 1: a large nitro bar, speed, and very short rewards. Nothing else in the middle.
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent?.append(e); return e; };

export function createHud(root) {
	const box = el('div', 'hud', root);
	const speed = el('div', 'hudSpeed', box), unit = el('span', 'hudUnit', null, 'km/h');
	const bar = el('div', 'nitro', box), fill = el('div', 'nitroFill', bar), pend = el('div', 'nitroPending', bar), label = el('div', 'nitroLabel', bar, 'NITRO');
	for (const k of [1, 2]) el('div', 'nitroTick', bar).style.left = `${k*100/3}%`;
	const reward = el('div', 'reward', root), hint = el('div', 'hint', root);
	let rewardT = 0, hintT = 0, hintShown = false;
	return {
		show(on) { box.hidden = !on; if (!on) { reward.classList.remove('show'); hint.classList.remove('show'); } },
		update(c, dt) {
			speed.textContent = Math.round(Math.abs(c.v)*3.6); speed.append(unit);
			fill.style.width = `${c.bar*100}%`;
			pend.style.left = `${c.bar*100}%`; pend.style.width = `${c.pending*100}%`;
			bar.classList.toggle('full', c.bar >= .999);
			bar.classList.toggle('burning', c.burning);
			bar.classList.toggle('low', c.bar < .1 && !c.burning);
			// the state in words too, not only in colour and glow
			const word = c.burning ? 'NITRO ON' : c.bar >= .999 ? 'NITRO FULL' : 'NITRO';
			if (label.textContent !== word) label.textContent = word;
			if ((rewardT -= dt) <= 0) reward.classList.remove('show');
			if ((hintT -= dt) <= 0) hint.classList.remove('show');
		},
		reward(text, seconds = 1.1) { reward.textContent = text; reward.classList.remove('show'); void reward.offsetWidth; reward.classList.add('show'); rewardT = seconds; },
		// the drift release hint: once, after the first good drift
		firstGoodDrift() { if (hintShown) return; hintShown = true; hint.textContent = 'Fire nitro right as a drift ends for an extra kick'; hint.classList.add('show'); hintT = 4.5; },
	};
}
