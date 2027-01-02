// The online screens: meeting by code, the portal with its players and waiting list, the account, and gearing up a car
import { LAPS, SEATS, cleanCode, cleanName, codeOk } from '../net/portal.js';
import { PARTS, MOST, priceOf } from '../driving/cars.js';

const LEVEL = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

export function createOnlineMenus(screens) {
	const { el, button } = screens;
	const field = (p, label, { type = 'text', value = '', max = 60, auto = 'off', mode }) => {
		const row = el('label', 'fieldRow', p); el('span', 'setLabel', row, label);
		const i = el('input', 'field', row); Object.assign(i, { type, value, maxLength: max, autocomplete: auto, spellcheck: false }); i.dataset.mode = mode;
		i.addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.preventDefault(); screens.layer.querySelector('button.primary')?.click(); } });
		return i;
	};
	const problem = (p, text = '') => { const e = el('p', 'problem', p, text); e.setAttribute('role', 'alert'); return e; };
	const choices = (p, label, mode, options, current, pick) => {
		const row = el('div', 'setRow', p); el('span', 'setLabel', row, label); const box = el('div', 'choices', row);
		for (const [value, text] of options) { const b = button(box, text, () => pick(value), value === current ? 'on' : ''); b.dataset.mode = `${mode}_${value}`; b.setAttribute('aria-pressed', value === current); }
	};
	// draw a screen again without losing the place in it
	const again = (build) => {
		const mode = screens.layer.contains(document.activeElement) ? document.activeElement.dataset.mode : null, top = screens.layer.querySelector('.panel')?.scrollTop ?? 0;
		screens.show(build); const panel = screens.layer.querySelector('.panel'); panel.scrollTop = top;
		if (mode) panel.querySelector(`[data-mode="${mode}"]`)?.focus({ preventScroll: true });
	};
	return {
		// name: a fixed one from the account, or what was typed last time. go(role, code, name)
		meet({ name, account, code = '', note = '', go, onBack, onAccount }) {
			screens.show((p) => {
				p.classList.add('onlinePanel');
				el('h2', '', p, 'Race online');
				el('p', 'sub', p, 'One of you opens a portal with a code. The others type the same code to find it. Up to four people race.');
				const who = account ? null : field(p, 'Your name', { value: name, max: 16, auto: 'nickname', mode: 'name' });
				if (account) el('p', 'note', p, `You race as ${name}.`);
				const c = field(p, 'Code', { value: code, max: 14, mode: 'code' }); c.classList.add('codeField'); c.placeholder = '3 to 10 letters or numbers';
				c.addEventListener('input', () => { const at = cleanCode(c.value); if (at !== c.value) c.value = at; });
				const bad = problem(p, note);
				const start = (role) => {
					const n = account ? name : cleanName(who.value), k = cleanCode(c.value);
					if (!n) { bad.textContent = 'Type your name first.'; who.focus(); return; }
					if (!(role === 'host' && !k) && !codeOk(k)) { bad.textContent = 'A code has 3 to 10 letters or numbers.'; c.focus(); return; }
					go(role, k, n);
				};
				const row = el('div', 'row', p);
				button(row, 'Find this portal', () => start('guest'), 'primary').dataset.mode = 'find';
				button(row, 'Open a portal', () => start('host')).dataset.mode = 'host';
				el('p', 'note', p, 'Opening a portal without a code makes one up for you.');
				if (!account) { const b = button(p, 'Log in to earn points', onAccount); b.dataset.mode = 'account'; }
				button(p, 'Back', onBack).dataset.mode = 'back';
			});
			screens.layer.querySelector(account || name ? '[data-mode=code]' : '[data-mode=name]')?.focus();
		},
		// st: the portal's state. me: our id. carName(id)
		portal({ st, me, mine, ready, carName, onSet, onStart, onCar, onLeave, onCopy }) {
			const host = st.role === 'host', S = st.settings;
			again((p) => {
				p.classList.add('onlinePanel', 'portalPanel');
				if (st.phase === 'searching' || st.phase === 'opening') {
					el('h2', '', p, host ? 'Opening the portal' : 'Searching'); el('p', 'codeShow', p, st.code);
					const e = el('p', 'sub', p, host ? 'One moment.' : 'Looking for a portal with this code. It is found as soon as somebody opens it.'); e.setAttribute('role', 'status');
					button(p, 'Stop', onLeave).dataset.mode = 'leave'; return;
				}
				el('h2', '', p, host ? 'Your portal' : 'Portal');
				const codeRow = el('div', 'codeRow', p); el('span', 'codeShow', codeRow, st.code); button(codeRow, 'Copy link', onCopy).dataset.mode = 'copy';
				const say = el('p', 'sub', p, mine === 'pending' ? (st.phase === 'racing' ? 'A race is on. You are on the waiting list and get in when it ends.' : 'The portal is full. You are on the waiting list.')
					: host ? (ready ? 'Start when everyone is here.' : 'Waiting for others. Or switch computer rivals on.') : st.phase === 'racing' ? 'The race is ending.' : 'Waiting for the host to start the race.');
				say.setAttribute('role', 'status');
				const list = (title, people, cls) => {
					el('h3', '', p, title); const ul = el('ul', 'people ' + cls, p);
					for (const q of people) { const li = el('li', q.id === me ? 'me' : '', ul); if (q.n) el('span', 'seatNo', li, `#${q.n}`); el('span', 'who', li, q.name); el('span', 'what', li, [carName(q.car), q.id === st.hostId ? 'host' : '', q.id === me ? 'you' : ''].filter(Boolean).join(' · ')); }
				};
				list(`In the race, ${st.players.length} of ${SEATS}`, st.players, 'in');
				if (st.pending.length) list(`Waiting list, ${st.pending.length}`, st.pending, 'waiting');
				if (host) {
					choices(p, 'Laps', 'laps', LAPS.map((n) => [n, String(n)]), S.laps, (v) => onSet({ laps: v }));
					choices(p, 'Computer rivals', 'ai', [[true, 'In'], [false, 'Out']], S.ai, (v) => onSet({ ai: v }));
					if (S.ai) choices(p, 'Rivals drive', 'level', Object.entries(LEVEL), S.difficulty, (v) => onSet({ difficulty: v }));
					choices(p, 'Weapons', 'arms', [[true, 'On'], [false, 'Off']], S.weapons, (v) => onSet({ weapons: v }));
				} else el('p', 'terms', p, [S.laps === 1 ? '1 lap' : `${S.laps} laps`, S.ai ? `computer rivals on ${LEVEL[S.difficulty]}` : 'no computer rivals', S.weapons ? 'weapons on' : 'weapons off'].join(' · '));
				if (host) { const b = button(p, 'Start the race', onStart, 'primary'); b.disabled = !ready; b.dataset.mode = 'start'; }
				const row = el('div', 'row', p);
				button(row, `Car: ${carName(st.players.concat(st.pending).find((q) => q.id === me)?.car)}`, onCar).dataset.mode = 'car';
				button(row, host ? 'Close the portal' : 'Leave', onLeave).dataset.mode = 'leave';
			});
		},
		// making: a new account, or logging in. submit({ name, email, password }) throws an Error with the reason in its message
		account({ making, submit, onSwitch, onBack }) {
			screens.show((p) => {
				p.classList.add('onlinePanel');
				el('h2', '', p, making ? 'Make an account' : 'Log in');
				el('p', 'sub', p, making ? 'Your points and upgrades follow you to every device you log in on.' : 'You stay logged in on this device until you log out.');
				const name = making ? field(p, 'Name', { max: 16, auto: 'nickname', mode: 'name' }) : null;
				const email = field(p, 'Email', { type: 'email', max: 200, auto: 'email', mode: 'email' });
				const pass = field(p, 'Password', { type: 'password', max: 72, auto: making ? 'new-password' : 'current-password', mode: 'password' });
				if (making) el('p', 'note', p, 'At least 8 characters. Keep it safe: there is no way yet to get a forgotten password back. The other racers see your name, never your email.');
				const bad = problem(p), text = making ? 'Make my account' : 'Log in';
				const b = button(p, text, async () => {
					if (b.disabled) return; bad.textContent = ''; b.disabled = true; b.textContent = 'One moment';
					try { await submit({ name: name?.value, email: email.value, password: pass.value }); } catch (e) { bad.textContent = e.message; b.disabled = false; b.textContent = text; }
				}, 'primary'); b.dataset.mode = 'submit';
				const row = el('div', 'row', p);
				button(row, making ? 'I have an account' : 'Make an account', onSwitch).dataset.mode = 'switch'; button(row, 'Back', onBack).dataset.mode = 'back';
			});
			screens.layer.querySelector('input')?.focus();
		},
		me({ player, onLogOut, onBack }) {
			screens.show((p) => {
				p.classList.add('onlinePanel');
				el('h2', '', p, player.name); el('p', 'pointsBig', p, `${player.points} points`);
				el('p', 'sub', p, `${player.races} ${player.races === 1 ? 'race' : 'races'}, ${player.wins} won, ${player.earned} points earned in all.`);
				el('p', 'note', p, 'Points come from finishing races: more for a better place, a longer race, harder rivals, and most against people. Spend them under Car, Gear up this car.');
				button(p, 'Back', onBack, 'primary').dataset.mode = 'back'; button(p, 'Log out', onLogOut).dataset.mode = 'logout';
			});
		},
		// gearing up one car. buy(part) returns { ok, why }
		gear({ car, player, levels, buy, onAccount, onBack, note = '' }) {
			again((p) => {
				p.classList.add('onlinePanel', 'gearPanel');
				el('h2', '', p, `Gear up: ${car.name}`);
				if (player) el('p', 'pointsBig', p, `${player.points} points`);
				else el('p', 'sub', p, 'Log in to earn points in races and spend them here.');
				const bad = problem(p, note);
				for (const part of PARTS) {
					const n = levels[part.id] ?? 0, row = el('div', 'gearRow', p), text = el('div', 'gearText', row);
					el('strong', '', text, part.name); el('span', 'note', text, part.about);
					const pips = el('div', 'pips', text); for (let i = 0; i < MOST; i++) el('span', i < n ? 'pip on' : 'pip', pips); el('span', 'pipText', pips, `Level ${n} of ${MOST}`);
					const b = button(row, n >= MOST ? 'Full' : `${priceOf(n)} points`, async () => { b.disabled = true; b.textContent = 'One moment'; try { await buy(part.id); } catch (e) { bad.textContent = e.message; b.disabled = false; b.textContent = `${priceOf(n)} points`; } });
					b.dataset.mode = `buy_${part.id}`; b.disabled = !player || n >= MOST || player.points < priceOf(n); b.setAttribute('aria-label', `${part.name}: ${b.textContent}`);
				}
				if (!player) button(p, 'Log in', onAccount).dataset.mode = 'account';
				button(p, 'Done', onBack, 'primary').dataset.mode = 'back';
			});
		},
	};
}
