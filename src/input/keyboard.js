// Keys, timestamped, so the driving sees each press at the step it happened
const MAP = {
	KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
	Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro', KeyR: 'reset',
};

const valuesOf = (down) => {
	const has = (a) => [...down].some((k) => MAP[k] === a);
	return {
		throttle: has('up') ? 1 : 0, brake: has('down') ? 1 : 0, steer: (has('right') ? 1 : 0) - (has('left') ? 1 : 0),
		analog: false, drift: has('drift'), nitro: has('nitro'), reset: has('reset'), source: 'keys',
	};
};

// onChange(timeMs, values) for every change that matters to the driving. onKey(e) for the other keys
export function keyboard(onChange, { onKey } = {}) {
	const down = new Set();
	const handle = (e, isDown) => {
		if (!MAP[e.code]) { if (isDown && !e.repeat) onKey?.(e); return; }
		e.preventDefault();
		if (isDown === down.has(e.code)) return; // key repeat
		isDown ? down.add(e.code) : down.delete(e.code);
		onChange(e.timeStamp, valuesOf(down));
	};
	addEventListener('keydown', (e) => handle(e, true));
	addEventListener('keyup', (e) => handle(e, false));
	addEventListener('blur', () => { if (down.size) { down.clear(); onChange(performance.now(), valuesOf(down)); } });
	return { held: () => down.size > 0 };
}
