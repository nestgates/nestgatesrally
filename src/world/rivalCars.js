// Rival cars: the sport body from car.js, each in its own colour with its race number on the doors and the bonnet
import * as T from 'three';
import * as R from '../../engine/race.js';
import { car as buildCar } from '../../engine/car.js';

// a small light NEST Gates icon on the front wing of every rival
const numberLivery = (number, ink, logos) => (g, view) => {
	if (view === 'top') { g.fillStyle = ink; g.fillRect(-2.3, -.09, 4.6, .18); g.fillStyle = '#f0f0f0'; g.write(String(number), 1.3, 0, .5, .6); return; }
	const d = g.door; g.fillStyle = '#f0f0f0';
	g.beginPath(); g.arc(d.x, d.y, d.height*.62, 0, Math.PI*2); g.fill();
	g.fillStyle = '#1a1a1a'; g.write(String(number), d.x, d.y, d.height*.8, d.height*1.1);
	g.fillStyle = ink; g.fillRect(-2.3, .36, 4.6, .05);
	if (logos) g.write(logos.nWave, d.x + d.width*.62, d.y + d.height*.1, d.height*.5, d.height*.6);
};

// rivals after the player, so the player keeps the reflections and its flames keep the heat haze
export function buildRivalCar(race, { color, roof, number }, { detail = .045, logos = null } = {}) {
	const ink = '#' + new T.Color(color).multiplyScalar(.55).getHexString();
	const car = buildCar({ body: 'sport', color, roof, rims: 0x9a9ea8, calipers: 0x2b2b2b, livery: numberLivery(number, ink, logos), detail });
	race.add(car);
	const flames = car.pipes.map((p) => { const f = R.flame({ length: 1.4, radius: .12 }); f.position.set(...p); car.add(f); return f; });
	return { car, flames };
}

// another player online: the car they chose, in the colour of their number
export const PAINT = [0xe0ab45, 0x7b5ea7, 0xd9d6cf, 0x2aa7a0];
export function buildPeerCar(race, { body, number }, { detail = .045, logos = null } = {}) {
	const color = PAINT[number - 1] ?? PAINT[0], ink = '#' + new T.Color(color).multiplyScalar(.55).getHexString();
	const car = buildCar({ body, color, roof: 0x1a1a1a, rims: 0xb9bcc2, calipers: 0x2b2b2b, livery: numberLivery(number, ink, logos), detail });
	race.add(car);
	const flames = car.pipes.map((p) => { const f = R.flame({ length: 1.4, radius: .12 }); f.position.set(...p); car.add(f); return f; });
	return { car, flames };
}

// the time trial ghost: the player's body, see through, no shadows
export function buildGhost(scene, source) {
	const ghost = source.clone(true);
	ghost.traverse((o) => {
		if (!o.isMesh && !o.isPoints) return;
		if (o.isPoints) { o.visible = false; return; }
		o.material = new T.MeshBasicMaterial({ color: 0xd8f060, transparent: true, opacity: .38, depthWrite: false });
		o.castShadow = o.receiveShadow = false;
	});
	ghost.visible = false; scene.add(ghost);
	return ghost;
}
