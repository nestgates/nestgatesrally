// The title menu, settings and the controls card. Built from the screens helpers, so keyboard, gamepad focus and touch
// all work the same everywhere.
import { clock } from './raceHud.js';

export const CONTROLS = [
	['Q', 'accelerate'], ['W', 'nitro'], ['S', 'brake, or drift while steering at speed: hold it longer for a bigger drift'], ['Arrows', 'steer'],
	['A', 'corner speed: hold it and the car slows to a safe speed for the next bend'], ['Space', 'drift'], ['R', 'back on the road'], ['C', 'camera: chase, close behind, bonnet'], ['Esc', 'pause'],
];

export function createMenus(screens, { logoUrl }) {
	const { el, button } = screens;
	// a switch row: several choices, the current one marked
	const choices = (p, label, options, current, pick) => {
		const row = el('div', 'setRow', p); el('span', 'setLabel', row, label);
		const box = el('div', 'choices', row);
		for (const [value, text] of options) {
			const b = button(box, text, () => { pick(value); for (const q of box.children) q.classList.toggle('on', q === b); q2(b); }, value === current ? 'on' : '');
			b.setAttribute('aria-pressed', value === current);
		}
		const q2 = (b) => { for (const q of box.children) q.setAttribute('aria-pressed', q === b); };
		return row;
	};
	const slider = (p, label, value, change) => {
		const row = el('label', 'setRow', p); el('span', 'setLabel', row, label);
		const r = el('input', 'setRange', row); r.type = 'range'; r.min = 0; r.max = 100; r.step = 5; r.value = Math.round(value*100);
		const out = el('span', 'setValue', row, `${r.value}`);
		r.addEventListener('input', () => { out.textContent = r.value; change(r.value/100); });
		return row;
	};

	return {
		title({ best, choice, onStart, onSettings, onControls }) {
			screens.show((p) => {
				p.classList.add('titlePanel');
				const img = el('img', 'logo', p); img.src = logoUrl; img.alt = 'NEST Gates Rally';
				el('h1', 'visuallyHidden', p, 'NEST Gates Rally');
				el('p', 'sub', p, 'Thousand Hills · 3 laps · drift to earn nitro, burn it to pass');
				for (const [label, mode, difficulty, key] of [['Race on Easy', 'race', 'easy', 'easy'], ['Race on Normal', 'race', 'normal', 'normal'], ['Race on Hard', 'race', 'hard', 'hard'], ['Time trial', 'trial', 'normal', 'trial']]) {
					const b = button(p, label, () => onStart(mode, difficulty), mode === choice.mode && (mode === 'trial' || difficulty === choice.difficulty) ? 'primary' : '');
					b.dataset.mode = key;
					if (best[key]) el('span', 'best', b, `best lap ${clock(best[key])}`);
				}
				const row = el('div', 'row', p);
				button(row, 'Settings', onSettings).dataset.mode = 'settings';
				button(row, 'Controls', onControls).dataset.mode = 'controls';
				el('p', 'keysHelp', p, 'Q accelerate · W nitro · S brake, or drift while steering · arrows steer · A corner speed · C camera · Esc pause');
			});
			screens.layer.querySelector('button.primary')?.focus();
		},
		// shown before the first race, and from the menu
		controls({ onGo, goText = 'Start' }) {
			screens.show((p) => {
				p.classList.add('controlsCard');
				el('h2', '', p, 'Controls');
				const list = el('dl', 'keyList', p);
				for (const [k, what] of CONTROLS) { el('dt', '', list, k); el('dd', '', list, what); }
				el('p', 'note', p, 'Gamepad: right trigger accelerates, left trigger brakes, left stick steers, A drifts, right bumper fires nitro, left bumper holds corner speed, Y changes the camera.');
				el('p', 'note', p, 'Touch: steer on the left; brake, drift and nitro on the right. The car accelerates by itself and slows for bends by itself (corner speed, a switch in Settings).');
				el('p', 'note', p, 'Drift through bends to fill the nitro bar, then burn it on the straights.');
				button(p, goText, onGo, 'primary').dataset.mode = 'go';
			});
		},
		settings({ values, onChange, onBack, onClearBest }) {
			screens.show((p) => {
				p.classList.add('settingsPanel');
				el('h2', '', p, 'Settings');
				const left = el('div', 'setCol', p), right = el('div', 'setCol', p);
				el('h3', '', left, 'Sound');
				slider(left, 'Master', values.master, (v) => onChange('master', v));
				slider(left, 'Engine', values.engine, (v) => onChange('engine', v));
				slider(left, 'Effects', values.effects, (v) => onChange('effects', v));
				slider(left, 'Music', values.music ?? .7, (v) => onChange('music', v));
				el('h3', '', left, 'Picture');
				choices(left, 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], values.quality, (v) => onChange('quality', v));
				el('p', 'note', left, 'Changing the quality restarts the game with the new level.');
				el('h3', '', right, 'Motion');
				choices(right, 'Reduced motion', [['auto', 'Like my device'], ['on', 'On'], ['off', 'Off']], values.reduced, (v) => onChange('reduced', v));
				el('p', 'note', right, 'Reduced motion: no camera shake, no speed blur, no speed streaks.');
				el('h3', '', right, 'Driving');
				choices(right, 'Steering help', [[1, 'On'], [0, 'Off']], values.assist, (v) => onChange('assist', v));
				choices(right, 'Touch corner speed', [[1, 'On'], [0, 'Off']], values.touchCorner, (v) => onChange('touchCorner', v));
				el('p', 'note', right, 'On a touch screen the car slows by itself to a safe speed for each bend. On a keyboard hold A, on a gamepad the left bumper.');
				el('p', 'note', right, 'Catch up help, on Easy and Normal only: a rival far behind may go up to 4 percent faster, and one far ahead up to 4 percent slower. Never in the last 300 m. Off on Hard and in time trial.');
				// clearing best times needs a hold
				const hold = button(right, 'Hold to clear best times', () => {}, 'hold');
				const bar = el('span', 'holdFill', hold); let timer = null;
				const stop = () => { clearTimeout(timer); timer = null; hold.classList.remove('holding'); };
				const startHold = () => { if (timer) return; hold.classList.add('holding'); timer = setTimeout(() => { stop(); onClearBest(); hold.firstChild.textContent = 'Best times cleared'; }, 1200); };
				hold.addEventListener('pointerdown', startHold); hold.addEventListener('pointerup', stop); hold.addEventListener('pointerleave', stop);
				hold.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startHold(); } });
				hold.addEventListener('keyup', stop);
				void bar;
				button(p, 'Back', onBack, 'primary').dataset.mode = 'back';
			});
			screens.layer.querySelector('button[data-mode="back"]')?.focus({ preventScroll: true });
		},
	};
}
