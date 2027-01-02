// The title menu, settings and the controls card. Built from the screens helpers, so keyboard, gamepad focus and touch
// all work the same everywhere.
import { clock } from './raceHud.js';

export const CONTROLS = [
	['Q', 'accelerate'], ['W', 'nitro'], ['S', 'brake, or drift while steering at speed: hold it longer for a bigger drift'], ['Arrows', 'steer'],
	['A', 'corner speed: hold it and the car slows to a safe speed for the next bend'], ['Space', 'drift'], ['E', 'missile: fires at the car in the brackets, and follows it'], ['D', 'mine: shoots straight ahead, then lies on the road'], ['R', 'back on the road'], ['C', 'camera: chase, close behind, bonnet'], ['Esc', 'pause'],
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
		title({ best, choice, onStart, onSettings, onControls, carName, onGarage, weapons, onWeapons, onOnline, player, onAccount }) {
			screens.show((p) => {
				p.classList.add('titlePanel');
				const img = el('img', 'logo', p); img.src = logoUrl; img.alt = 'NEST Gates Rally';
				el('h1', 'visuallyHidden', p, 'NEST Gates Rally');
				el('p', 'sub', p, 'Thousand Hills · 3 laps · drift to earn nitro, burn it to pass');
				// the car and the weapons, above the races they apply to
				const setup = el('div', 'row setupRow', p);
				button(setup, `Car: ${carName}`, onGarage).dataset.mode = 'garage';
				const arms = button(setup, '', () => { weapons = !weapons; onWeapons(weapons); }); arms.dataset.mode = 'weapons';
				arms.textContent = `Weapons: ${weapons ? 'On' : 'Off'}`; arms.setAttribute('aria-pressed', weapons);
				for (const [label, mode, difficulty, key] of [['Race on Easy', 'race', 'easy', 'easy'], ['Race on Normal', 'race', 'normal', 'normal'], ['Race on Hard', 'race', 'hard', 'hard'], ['Time trial', 'trial', 'normal', 'trial']]) {
					const b = button(p, label, () => onStart(mode, difficulty), mode === choice.mode && (mode === 'trial' || difficulty === choice.difficulty) ? 'primary' : '');
					b.dataset.mode = key;
					if (best[key]) el('span', 'best', b, `best lap ${clock(best[key])}`);
				}
				const people = el('div', 'row', p);
				button(people, 'Race online', onOnline).dataset.mode = 'online';
				const who = button(people, player ? '' : 'Log in', onAccount, 'whoBtn'); who.dataset.mode = 'account'; if (player) { el('span', 'whoName', who, player.name); el('span', 'best', who, `${player.points} points`); }
				const row = el('div', 'row', p);
				button(row, 'Settings', onSettings).dataset.mode = 'settings';
				button(row, 'Controls', onControls).dataset.mode = 'controls';
				el('p', 'keysHelp', p, 'Q accelerate · W nitro · S brake, or drift while steering · arrows steer · E missile · D mine · A corner speed · Esc pause');
			});
			screens.layer.querySelector('button.primary')?.focus();
		},
		// the cars: pick one and see it on the grid. Every car is free. pick(id) builds it and shows it
		garage({ cars, current, pick, onBack, onGear }) {
			screens.show((p) => {
				p.classList.add('titlePanel', 'garagePanel');
				el('h2', '', p, 'Choose your car');
				el('p', 'sub', p, 'Every car is free. The differences are small, a few percent: pick the one you like to drive.');
				const list = el('div', 'garageList', p), about = el('p', 'garageAbout', p), stats = el('div', 'garageStats', p), bars = {};
				for (const k of ['Top speed', 'Pull', 'Grip', 'Toughness']) { el('span', '', stats, k); bars[k] = el('div', 'garageFill', el('div', 'garageBar', stats)); }
				const describe = (car) => {
					about.textContent = car.about; const t = car.tune, far = (x = 1) => .6 + (x - 1)*4;
					for (const [k, v] of Object.entries({ 'Top speed': far(t.vTop), Pull: far(t.accel), Grip: far(t.aLat), Toughness: .4 + (car.keep ?? 0)*2.5 })) { bars[k].style.width = `${Math.round(Math.min(1, v)*100)}%`; }
					for (const b of list.children) { b.classList.toggle('on', b.dataset.car === car.id); b.setAttribute('aria-pressed', b.dataset.car === car.id); }
				};
				for (const car of cars) {
					const b = button(list, car.name, async () => { about.textContent = `Building the ${car.name}`; await pick(car.id); describe(car); });
					b.dataset.car = car.id;
				}
				describe(cars.find((c) => c.id === current) ?? cars[0]);
				button(p, 'Gear up this car', onGear).dataset.mode = 'gear';
				button(p, 'Done', onBack, 'primary').dataset.mode = 'back';
			});
			screens.layer.querySelector(`button[data-car="${current}"]`)?.focus({ preventScroll: true });
		},
		// shown before the first race, and from the menu
		controls({ onGo, goText = 'Start' }) {
			screens.show((p) => {
				p.classList.add('controlsCard');
				el('h2', '', p, 'Controls');
				const list = el('dl', 'keyList', p);
				for (const [k, what] of CONTROLS) { el('dt', '', list, k); el('dd', '', list, what); }
				el('p', 'note', p, 'Gamepad: right trigger accelerates, left trigger brakes, left stick steers, A drifts, right bumper fires nitro, left bumper holds corner speed, B fires a missile, pressing the right stick (or d pad down) fires a mine, Y changes the camera.');
				el('p', 'note', p, 'Touch: steer on the left; brake, drift and nitro on the right. The car accelerates by itself and slows for bends by itself (corner speed, a switch in Settings).');
				el('p', 'note', p, 'Drift through bends to fill the nitro bar, then burn it on the straights.');
				el('p', 'note', p, 'Weapons: drive through a pickup to load it. When a missile is coming, wait for Dodge now, then drift, or swerve the other way. Too early, too late or just holding your turn, and it hits.');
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
				el('p', 'note', right, 'Weapons: rivals leave at least 8 seconds between missiles at you, and after a hit nothing can hit you for 3 seconds.');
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
