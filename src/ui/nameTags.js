// The names of the other people, over their cars. Small, and gone when a car is far away or behind
import * as T from 'three';

export function createNameTags(root) {
	const box = document.createElement('div'); box.className = 'nameTags'; root.prepend(box);
	const tags = new Map(), p = new T.Vector3();
	return {
		clear() { box.innerHTML = ''; tags.clear(); },
		// cars: [{ key, name, at: { x, y, z } }]
		update(cars, camera, width, height) {
			for (const { key, name, at } of cars) {
				let t = tags.get(key); if (!t) { t = document.createElement('span'); t.className = 'nameTag'; t.textContent = name; box.append(t); tags.set(key, t); }
				p.set(at.x, at.y + 2.1, at.z); const far = p.distanceTo(camera.position); p.project(camera);
				const on = p.z < 1 && far < 130 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
				t.hidden = !on; if (on) { t.style.transform = `translate(-50%, -100%) translate(${((p.x + 1)/2*width).toFixed(1)}px, ${((1 - p.y)/2*height).toFixed(1)}px)`; t.style.opacity = far > 90 ? (130 - far)/40 : 1; }
			}
		},
	};
}
