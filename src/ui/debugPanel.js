// Debug panel: speed, drift angle, nitro gain and where the car is. No minus signs: sides are words.
import { wrapAngle } from '../driving/trackModel.js';

const side = (x, unit, digits = 0) => Math.abs(x) < .5*10**-digits ? `0${unit}` : `${Math.abs(x).toFixed(digits)}${unit} ${x > 0 ? 'right' : 'left'}`;

export function createDebugPanel(root) {
	const box = document.createElement('pre'); box.className = 'debug'; box.hidden = !/[?&]debug/.test(location.search); root.append(box); // F2
	let t = 0, frames = 0, frameMs = 0, worstMs = 0;
	return {
		update(c, info, dt) {
			frames++; frameMs += dt*1000; worstMs = Math.max(worstMs, dt*1000);
			if ((t += dt) < .1) return;
			const beta = wrapAngle(c.thN - c.thM)*180/Math.PI;
			const mode = c.drifting ? 'drifting' : c.recovering ? 'catching' : 'grip';
			box.textContent = [
				`Speed       ${Math.round(Math.abs(c.v)*3.6)} km/h${c.v < -.3 ? ' reverse' : ''}  gear ${info.show.gear}`,
				`Drift       ${side(beta, '°')}  ${mode}${c.drifting ? `  ${c.driftTime.toFixed(1)} s` : ''}`,
				`Nitro       ${Math.round(c.bar*100)} %  pending ${Math.round(c.pending*100)} %  earned ${Math.round(c.earned*100)} %${c.burning ? '  burning' : ''}`,
				`Gain        ${c.gain.toFixed(2)} per s  bend factor ${c.bend.toFixed(2)}`,
				`Surface     ${c.surface}  grip ${c.grip.toFixed(2)}${c.contact ? '  barrier' : ''}${c.wallSlowing ? `  slowing to ${Math.round(c.wallLimit*3.6)} km/h` : ''}`,
				`Slope       ${Math.abs(c.grade*100).toFixed(1)} % ${c.grade > .002 ? 'up' : c.grade < -.002 ? 'down' : ''}`,
				`Metre       ${c.s.toFixed(0)} of ${info.length.toFixed(0)}  offset ${side(c.d, ' m', 1)}`,
				`Zone        ${info.zone}`,
				`Frame       ${(frameMs/frames).toFixed(1)} ms average  ${worstMs.toFixed(1)} ms worst  ${info.steps} steps`,
				`Hits        ${c.hits}`,
			].join('\n');
			t = 0; frames = 0; frameMs = 0; worstMs = 0;
		},
		toggle() { box.hidden = !box.hidden; },
	};
}
