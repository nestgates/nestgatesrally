// The race display: position, lap, times, the five lights, short messages in the middle and a small map.
// Positions are shown as numbers and words, never by colour alone.
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
export const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const clock = (t) => { if (t === null || t === undefined || !isFinite(t)) return '0:00.00'; const m = Math.floor(t/60), s = t - m*60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };

export function createRaceHud(root, road) {
	const box = el('div', 'raceHud', root);
	const pos = el('div', 'rhPos', box), lap = el('div', 'rhLap', box), time = el('div', 'rhTime', box), best = el('div', 'rhBest', box), ghost = el('div', 'rhBest', box);
	const lights = el('div', 'lights', root), bulbs = [0, 1, 2, 3, 4].map(() => el('div', 'bulb', lights));
	const banner = el('div', 'banner', root), wrong = el('div', 'wrongWay', root, 'Wrong way');
	// the map: the lap drawn once, dots for the cars
	const map = el('canvas', 'miniMap', root); map.width = map.height = 180;
	const g = map.getContext('2d'), pts = [];
	for (let s = 0; s < road.length; s += 8) { const [x, , z] = road.at(s, 0); pts.push([x, z]); }
	const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), lo = [Math.min(...xs), Math.min(...zs)], span = Math.max(Math.max(...xs) - lo[0], Math.max(...zs) - lo[1]);
	const toMap = (x, z) => [14 + (x - lo[0])/span*152, 14 + (z - lo[1])/span*152];
	let bannerT = 0;
	const api = {
		show(on) { for (const e of [box, lights, map]) e.hidden = !on; if (!on) { wrong.classList.remove('show'); banner.classList.remove('show'); } },
		update(sim, dt) {
			const p = sim.player, race = sim.mode === 'race';
			pos.hidden = !race;
			if (race) { pos.innerHTML = ''; el('span', 'rhPlace', pos, ordinal(p.place)); el('span', 'rhOf', pos, ` of ${sim.cars.length}`); }
			const lapNo = Math.min(p.lap + 1, sim.laps);
			lap.textContent = sim.laps > 100 ? 'Free drive' : `Lap ${lapNo} of ${sim.laps}`;
			const now = sim.state === 'racing' ? (p.finish ?? sim.raceT) - (p.finish !== null ? 0 : p.lapStart) : 0;
			time.textContent = p.finish !== null ? `Total ${clock(p.finish)}` : clock(now);
			best.textContent = p.best !== null ? `Best ${clock(p.best)}` : '';
			ghost.textContent = sim.mode === 'trial' && sim.ghost ? `Ghost ${clock(sim.ghost.time)}` : '';
			lights.classList.toggle('on', sim.state === 'countdown');
			bulbs.forEach((b, i) => b.classList.toggle('lit', sim.state === 'countdown' && i < sim.lights));
			wrong.classList.toggle('show', p.wrongWay);
			if ((bannerT -= dt) <= 0) banner.classList.remove('show');
			// the map
			g.clearRect(0, 0, 180, 180); g.lineWidth = 5; g.strokeStyle = '#f0f0f0aa'; g.lineJoin = 'round'; g.beginPath();
			for (const [x, z] of pts) g.lineTo(...toMap(x, z)); g.closePath(); g.stroke();
			// not by colour alone: the player is an arrow pointing the way it drives, rivals are circles with their number
			for (const car of [...sim.cars].sort((a, b) => a.player - b.player)) {
				const [x, y] = toMap(car.c.x, car.c.z);
				g.lineWidth = 2; g.strokeStyle = '#1a1a1a';
				if (car.player) {
					const a = car.c.thM, [ax, ay] = [Math.cos(a), Math.sin(a)];
					g.beginPath(); g.moveTo(x + ax*9, y + ay*9); g.lineTo(x - ax*6 - ay*6, y - ay*6 + ax*6); g.lineTo(x - ax*3, y - ay*3); g.lineTo(x - ax*6 + ay*6, y - ay*6 - ax*6); g.closePath();
					g.fillStyle = '#b5cc3c'; g.fill(); g.stroke();
				} else {
					g.beginPath(); g.arc(x, y, 7.5, 0, Math.PI*2);
					g.fillStyle = '#' + (car.color ?? 0xffffff).toString(16).padStart(6, '0'); g.fill(); g.stroke();
					g.fillStyle = '#f0f0f0'; g.font = '800 9px Montserrat, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
					g.fillText(String(car.number ?? ''), x, y + .5);
				}
			}
		},
		banner(text, seconds = 1.2) { banner.textContent = text; banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show'); bannerT = seconds; },
	};
	return api;
}
