// Weapons on the display: what is loaded and its key, brackets on the car a missile would take, and the warning when one
// is coming. Every state is said in words as well as in colour, and nothing flashes.
import * as T from 'three';
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent?.append(e); return e; };
const set = (e, text) => { if (e.textContent !== text) e.textContent = text; };

export function createItemHud(root, { most = 2 } = {}) {
	const box = el('div', 'arms'); root.querySelector('.hud').prepend(box);
	const slot = (key, name) => { const s = el('div', 'arm', box); el('span', 'armKey', s, key); el('span', 'armName', s, name); const n = el('span', 'armCount', s, '0'); return { s, n }; };
	const missile = slot('E', 'Missile'), mine = slot('D', 'Mine');
	const lock = el('div', 'lockBox', root), lockText = el('span', 'lockText', lock);
	const warn = el('div', 'incoming', root), warnText = el('div', 'incomingText', warn), track = el('div', 'incomingTrack', warn), fill = el('div', 'incomingFill', track);
	const p = new T.Vector3(); let visible = false;
	const api = {
		show(on) { visible = on; box.hidden = !on; if (!on) { lock.hidden = true; warn.hidden = true; } },
		// target: where the locked car is drawn ({ x, y, z }), or null
		update(items, me, target, camera, width, height) {
			if (!visible) return;
			for (const [q, n] of [[missile, me.missiles], [mine, me.mines]]) { set(q.n, `${n} of ${most}`); q.s.classList.toggle('none', !n); }
			missile.s.classList.toggle('ready', me.locked);
			let on = false;
			if (target && me.missiles > 0) {
				p.set(target.x, target.y + .8, target.z); const far = p.distanceTo(camera.position); p.project(camera);
				if (p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05) {
					on = true; const size = Math.max(34, Math.min(190, 2.9*height/(2*Math.tan(camera.fov*Math.PI/360)*far)));
					lock.style.transform = `translate(${((p.x + 1)/2*width - size/2).toFixed(1)}px, ${((1 - p.y)/2*height - size/2).toFixed(1)}px)`; lock.style.width = lock.style.height = `${size.toFixed(0)}px`;
					lock.classList.toggle('locked', me.locked); set(lockText, me.locked ? 'Locked' : 'Locking');
				}
			}
			lock.hidden = !on;
			const m = items.incoming(me), now = !!m?.open && !m.lost;
			warn.hidden = !m || m.lost; if (warn.hidden) return;
			warn.classList.toggle('now', now); set(warnText, now ? 'Dodge now: drift or swerve' : 'Missile behind you');
			fill.style.width = `${Math.max(0, Math.min(1, m.tti/3))*100}%`;
		},
	};
	api.show(false);
	return api;
}
