// The player car: the hatch from car.js in NEST Gates colours. Off white paint, near black roof, one lime stripe, the
// charcoal emblem and the name on both doors (car.js writes them the right way round on each side), lime calipers,
// the rear wing with nestgates.site on top, where the chase camera sees it.
import * as T from 'three';
import * as R from '../../engine/race.js';
import { car as buildCar } from '../../engine/car.js';

function livery(logos) {
	return (g, view) => {
		if (view === 'top') { g.fillStyle = '#b5cc3c'; g.fillRect(-2.4, .2, 4.8, .16); return; } // the one stripe, a little right of the middle
		const d = g.door;
		g.fillStyle = '#4f4e51';
		if (logos) g.write(logos.emblem, d.x + d.width*.26, d.y + d.height*.04, d.height*1.05, d.width*.4);
		g.write('NEST Gates', d.x - d.width*.2, d.y - d.height*.05, d.height*.4, d.width*.55, '800 100px Montserrat, "Segoe UI", Arial, sans-serif');
		g.fillStyle = '#b5cc3c'; g.fillRect(d.x - d.width*.47, d.y - d.height*.36, d.width*.54, .025);
	};
}

// the wing's top, as text the camera reads from behind
function wingPlate(car, art) {
	const wing = car.children[car.children.length - 1]; wing.geometry.computeBoundingBox();
	const b = wing.geometry.boundingBox, c = document.createElement('canvas'); c.width = 1024; c.height = 240;
	const g = c.getContext('2d'); g.fillStyle = '#101012'; g.fillRect(0, 0, 1024, 240);
	g.font = '800 150px Montserrat, "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
	const w = g.measureText(art?.site ?? 'nestgates.site').width, k = Math.min(1, 960/w); g.save(); g.translate(512, 124); g.scale(k, k);
	g.fillStyle = '#f0f0f0'; g.fillText('nestgates', -g.measureText('.site').width/2, 0); g.fillStyle = '#b5cc3c'; g.fillText('.site', g.measureText('nestgates').width/2, 0); g.restore();
	const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
	const width = (b.max.z - b.min.z)*.94, depth = (b.max.x - b.min.x)*.86;
	const geo = new T.PlaneGeometry(width, depth).rotateX(-Math.PI/2).rotateY(-Math.PI/2).rotateZ(.12); // reads left to right from behind, top toward the nose
	const plate = new T.Mesh(geo, new T.MeshStandardMaterial({ map: t, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }));
	plate.position.set((b.min.x + b.max.x)/2, b.max.y + .002, 0);
	car.add(plate);
}

export function buildPlayerCar(race, { detail = .035, logos = null } = {}) {
	const car = buildCar({ body: 'hatch', color: 0xeeeeea, roof: 0x1a1a1a, rims: 0x2b2b2b, calipers: 0xb5cc3c, wing: true, livery: livery(logos), detail });
	wingPlate(car);
	race.add(car); // the player first: it gets reflections and makes waves
	// the player's flames are made before any other flame, so they get the heat haze
	const flames = car.pipes.map((p) => { const f = R.flame(); f.position.set(...p); car.add(f); return f; });
	return { car, flames };
}
