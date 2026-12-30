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
	addEventListener('keydown', (e) => {
		if (!current || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
		const list = [...current.querySelectorAll('button:not([disabled]), input, select')]; if (!list.length) return;
		const i = list.indexOf(document.activeElement), step = e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1;
		if (document.activeElement?.type === 'range' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return;
		list[(i + step + list.length) % list.length].focus(); e.preventDefault(); e.stopPropagation();
	}, true);
	return {
		get open() { return current !== null; },
		close, button, el, layer, show: open,
		pause({ onResume, onRestart, onMenu }) {
			open((p) => {
				el('h2', '', p, 'Paused');
				button(p, 'Resume', onResume, 'primary'); button(p, 'Restart', onRestart); button(p, 'Menu', onMenu);
			});
		},
		results(sim, { onAgain, onMenu, best }) {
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
				const row = el('div', 'row', p);
				button(row, sim.mode === 'race' ? 'Race again' : 'Go again', onAgain, 'primary'); button(row, 'Menu', onMenu);
				const link = el('a', 'quiet', p, 'Built by NEST Gates'); link.href = 'https://nestgates.site'; link.target = '_blank'; link.rel = 'noopener';
			});
		},
	};
}
