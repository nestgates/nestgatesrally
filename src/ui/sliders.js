// Live sliders for every tuning value. Changes apply at once and are kept in the browser when storage is allowed.
import { SPEC, defaults } from '../driving/params.js';

const KEY = 'nestRallyTuning';
const store = {
	load() { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } },
	save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked: still works */ } },
};
const decimals = (step) => Math.max(0, -Math.floor(Math.log10(step) + 1e-9));

export function loadTuning() {
	const P = defaults(), saved = store.load();
	for (const k in saved) if (k in SPEC && Number.isFinite(saved[k])) P[k] = saved[k];
	return P;
}

export function createSliders(root, P) {
	const box = document.createElement('div'); box.className = 'sliders'; box.hidden = true; root.append(box);
	const head = document.createElement('div'); head.className = 'slidersHead'; head.textContent = 'Tuning  (T to close)'; box.append(head);
	const changed = () => Object.fromEntries(Object.keys(SPEC).filter((k) => P[k] !== SPEC[k][0]).map((k) => [k, P[k]]));
	const rows = {};
	let group = null;
	for (const [k, [def, min, max, step, label, g]] of Object.entries(SPEC)) {
		if (g !== group) { group = g; const h = document.createElement('div'); h.className = 'slidersGroup'; h.textContent = g; box.append(h); }
		const row = document.createElement('label'); row.className = 'slider';
		const name = document.createElement('span'); name.textContent = label;
		const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value: P[k] });
		const out = document.createElement('output');
		const show = () => { out.textContent = Number(P[k]).toFixed(decimals(step)); row.classList.toggle('moved', P[k] !== def); };
		input.addEventListener('input', () => { P[k] = Number(input.value); show(); store.save(changed()); });
		input.addEventListener('keydown', (e) => e.stopPropagation()); // arrows move the slider, not the car
		row.append(name, input, out); box.append(row); rows[k] = { input, show }; show();
	}
	const buttons = document.createElement('div'); buttons.className = 'slidersButtons'; box.append(buttons);
	const button = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.addEventListener('click', fn); buttons.append(b); return b; };
	const copy = button('Copy changed values', async () => {
		const text = JSON.stringify(changed(), null, 1);
		try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { console.log(text); copy.textContent = 'Printed to console'; }
		setTimeout(() => { copy.textContent = 'Copy changed values'; }, 1500);
	});
	button('Reset all', () => { Object.assign(P, defaults()); for (const k in rows) { rows[k].input.value = P[k]; rows[k].show(); } store.save({}); });
	return { toggle() { box.hidden = !box.hidden; }, get open() { return !box.hidden; } };
}
