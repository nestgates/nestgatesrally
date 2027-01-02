// Menus over the game: the start menu, pause and results. Buttons are real buttons, so keyboard focus, Enter and
// touch all work; the arrow keys move between them.
import { clock, ordinal } from './raceHud.js';

const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

export function createScreens(root) {
	const layer = el('div', 'screens', root);
	let current = null;
	const open = (build) => {
		layer.innerHTML = ''; layer.hidden = false;
		const panel = el('div', 'panel', layer); build(panel);
		current = panel; panel.querySelector('button')?.focus({ preventScroll: true });
	};
	const close = () => { layer.hidden = true; layer.innerHTML = ''; current = null; };
	const button = (parent, text, go, cls = '') => { const b = el('button', 'btn ' + cls, parent, text); b.type = 'button'; b.addEventListener('click', () => go()); return b; };
	const move = (step) => {
		const list = [...current.querySelectorAll('button:not([disabled]), input, select')]; if (!list.length) return false;
		const i = list.indexOf(document.activeElement);
		list[(i + step + list.length) % list.length].focus(); return true;
	};
	addEventListener('keydown', (e) => {
		if (!current || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
		if (document.activeElement?.tagName === 'INPUT' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return;
		if (move(e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1)) { e.preventDefault(); e.stopPropagation(); }
	}, true);
	return {
		get open() { return current !== null; },
		close, button, el, layer, show: open,
		// standard gamepad buttons pressed this picture: 12 to 15 the d pad, 0 A, 1 B. Returns true for B (go back)
		pad(pressed) {
			if (!current) return false;
			const a = document.activeElement, range = a?.type === 'range';
			for (const b of pressed) {
				if (b === 12) move(-1); else if (b === 13) move(1);
				else if (b === 14 || b === 15) { if (range) { if (b === 14) a.stepDown(); else a.stepUp(); a.dispatchEvent(new Event('input', { bubbles: true })); } else move(b === 14 ? -1 : 1); }
				else if (b === 0 && a?.tagName === 'BUTTON') a.click();
				else if (b === 1) return true;
			}
			return false;
		},
		pause({ onResume, onRestart, onMenu }) {
			open((p) => {
				el('h2', '', p, 'Paused');
				button(p, 'Resume', onResume, 'primary'); button(p, 'Restart', onRestart); button(p, 'Menu', onMenu);
			});
		},
		setPoints(text) { const line = layer.querySelector('.pointsLine'); if (line) line.textContent = text; },
		// online: the race goes on behind this, nobody can stop it for the others
		raceMenu({ onResume, onLeave, host }) {
			open((p) => {
				el('h2', '', p, 'The race goes on');
				el('p', 'note', p, host ? 'An online race cannot be paused. You are the host: if you leave, the portal closes for everyone.' : 'An online race cannot be paused. If you leave, you are out of this race.');
				button(p, 'Back to the race', onResume, 'primary'); button(p, 'Leave the portal', onLeave);
			});
		},
		// again: what the first button says. points: { text } or null; setPoints(text) changes it when the server has answered
		results(sim, { onAgain, onMenu, best, again = sim.mode === 'race' ? 'Race again' : 'Go again', menu = 'Menu', points = null }) {
			open((p) => {
				const rows = sim.results(), me = rows.find((r) => r.player);
				el('h2', '', p, sim.mode === 'race' ? `You finished ${ordinal(me.place)}` : 'Time trial');
				const table = el('table', 'results', p), head = el('tr', '', table);
				for (const h of sim.mode === 'race' ? ['Place', 'Driver', 'Time', 'Best lap'] : ['Lap', 'Time']) el('th', '', head, h);
				if (sim.mode === 'race') for (const r of rows) {
					const tr = el('tr', r.player ? 'me' : '', table);
					el('td', '', tr, ordinal(r.place)); el('td', '', tr, `${r.name}  #${r.number}`);
					el('td', '', tr, r.time === null ? 'Did not finish' : (r.estimated ? 'about ' : '') + clock(r.time)); el('td', '', tr, r.best ? clock(r.best) : '');
				} else me.laps.forEach((t, i) => { const tr = el('tr', t === me.best ? 'me' : '', table); el('td', '', tr, `Lap ${i + 1}`); el('td', '', tr, clock(t)); });
				if (best) el('p', 'note', p, best);
				if (points) { const line = el('p', 'pointsLine', p, points.text); line.setAttribute('role', 'status'); }
				const row = el('div', 'row', p);
				button(row, again, onAgain, 'primary'); button(row, menu, onMenu);
				const link = el('a', 'quiet', p, 'Built by NEST Gates'); link.href = 'https://nestgates.site'; link.target = '_blank'; link.rel = 'noopener';
			});
		},
	};
}
