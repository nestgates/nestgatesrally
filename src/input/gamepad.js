// Standard gamepad layout: triggers for throttle and brake, left stick steers, A drift, right bumper nitro, left bumper corner speed,
// B missile, right stick press or d pad down mine, X back on road, Y camera, Start pause. Gamepads can only be read once per picture.
const DEAD = .12;
const shape = (x) => { const a = Math.abs(x); return a < DEAD ? 0 : Math.sign(x)*((a - DEAD)/(1 - DEAD))**1.4; };

export function gamepad() {
	let last = null, buttonsWas = [];
	return {
		// returns driving values when a pad is in use, else null. pressed: buttons that went down this picture
		poll() {
			const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected);
			if (!pad) return { values: null, pressed: [] };
			const b = (i) => pad.buttons[i]?.value ?? 0, held = (i) => !!pad.buttons[i]?.pressed;
			const pressed = pad.buttons.map((q, i) => q.pressed && !buttonsWas[i] ? i : -1).filter((i) => i >= 0);
			buttonsWas = pad.buttons.map((q) => q.pressed);
			const values = { throttle: b(7), brake: b(6), steer: shape(pad.axes[0] ?? 0), analog: true, slide: false, drift: held(0), nitro: held(5), corner: held(4), reset: held(2), missile: held(1), mine: held(11) || held(13), source: 'pad' };
			const busy = values.throttle > .05 || values.brake > .05 || Math.abs(values.steer) > 0 || values.drift || values.nitro || values.corner || values.reset || values.missile || values.mine;
			const key = JSON.stringify(values);
			const changed = key !== last; last = key;
			return { values: busy || changed ? values : null, changed, pressed };
		},
	};
}
