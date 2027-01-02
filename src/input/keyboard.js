// Keys, timestamped, so the driving sees each press at the step it happened. Physical positions (event.code), so the
// layout of the keyboard does not matter. S does not brake by itself: the driving decides whether it drifts or brakes.
// Only the arrows steer. A holds corner speed. E fires a missile, D a mine: each press fires once
export const MAP = {
	KeyQ: 'up', ArrowUp: 'up', KeyW: 'nitro', KeyN: 'nitro', KeyS: 'slide', ArrowDown: 'slide',
	ArrowLeft: 'left', ArrowRight: 'right', KeyA: 'corner', KeyE: 'missile', KeyD: 'mine', Space: 'drift', KeyR: 'reset',
};

export const valuesOf = (down) => {
	const has = (a) => [...down].some((k) => MAP[k] === a);
	return {
		throttle: has('up') ? 1 : 0, brake: 0, slide: has('slide'), steer: (has('right') ? 1 : 0) - (has('left') ? 1 : 0),
		analog: false, drift: has('drift'), nitro: has('nitro'), reset: has('reset'), corner: has('corner'), missile: has('missile'), mine: has('mine'), source: 'keys',
	};
};

// onChange(timeMs, values) for every change that matters to the driving. onKey(e) for the other keys
export function keyboard(onChange, { onKey } = {}) {
	const down = new Set();
	// typing a name or a code is not driving
	const typing = (e) => e.target?.tagName === 'INPUT' && e.target.type !== 'range';
	const handle = (e, isDown) => {
		if (isDown && e.code !== 'Escape' && typing(e)) return;
		if (!MAP[e.code]) { if (isDown && !e.repeat) onKey?.(e); return; }
		if (!typing(e)) e.preventDefault();
		if (isDown === down.has(e.code)) return; // key repeat
		isDown ? down.add(e.code) : down.delete(e.code);
		onChange(e.timeStamp, valuesOf(down));
	};
	addEventListener('keydown', (e) => handle(e, true));
	addEventListener('keyup', (e) => handle(e, false));
	addEventListener('blur', () => { if (down.size) { down.clear(); onChange(performance.now(), valuesOf(down)); } });
	return { held: () => down.size > 0 };
}
