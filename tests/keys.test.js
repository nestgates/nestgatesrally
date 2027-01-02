// Keyboard: Q throttle, W nitro, S drifts or brakes. The S rule lives in the driving code, because it depends on speed
import { describe, it, expect } from 'vitest';
import { DT, KMH, params, straightWorld, testWorld, run, createCar } from './helpers.js';
import { MAP, valuesOf } from '../src/input/keyboard.js';

const P = params();
// keyboard input as the key handler sends it: steering ramps, brake is never sent
const keys = ({ q = false, w = false, s = false, steer = 0, space = false } = {}) => ({ ...valuesOf(new Set([q && 'KeyQ', w && 'KeyW', s && 'KeyS', space && 'Space', steer > 0 && 'ArrowRight', steer < 0 && 'ArrowLeft'].filter(Boolean))) });
// a long bend with no barrier, so a drift earns gain and never touches a wall
const bendCar = (kmh, bar) => { const w = testWorld([{ len: 20 }, { r: 70, angle: 300 }], { barrier: 1e9, roadHalf: 1e9 }); return { w, c: createCar(w, { s: 10, v: kmh*KMH, bar }) }; };
const car = (kmh, { bar = 1/3, grip = 1 } = {}) => { const w = straightWorld(4000, { grip, surface: grip < 1 ? 'dirt' : 'asphalt' }); return { w, c: createCar(w, { s: 100, v: kmh*KMH, bar }) }; };

describe('the key map', () => {
	it('uses physical key positions: Q and Up throttle, W and N nitro, S and Down the drift or brake key, only the arrows steer, A corner speed, Space drift', () => {
		for (const code of Object.keys(MAP)) expect(code).toMatch(/^(Key[A-Z]|Arrow(Up|Down|Left|Right)|Space)$/);
		const one = (code) => valuesOf(new Set([code]));
		for (const code of ['KeyQ', 'ArrowUp']) expect(one(code)).toMatchObject({ throttle: 1, nitro: false, slide: false, brake: 0 });
		for (const code of ['KeyW', 'KeyN']) expect(one(code)).toMatchObject({ throttle: 0, nitro: true });
		for (const code of ['KeyS', 'ArrowDown']) expect(one(code)).toMatchObject({ slide: true, brake: 0, throttle: 0 });
		expect(one('ArrowLeft').steer).toBe(-1); expect(one('ArrowRight').steer).toBe(1);
		expect(one('KeyA')).toMatchObject({ steer: 0, corner: true, throttle: 0 }); expect(one('KeyD').steer).toBe(0);
		expect(one('Space').drift).toBe(true);
	});
	it('E fires a missile and D a mine, and neither touches the driving', () => {
		const none = valuesOf(new Set());
		expect(valuesOf(new Set(['KeyE']))).toEqual({ ...none, missile: true }); expect(valuesOf(new Set(['KeyD']))).toEqual({ ...none, mine: true });
	});
	it('Shift does nothing, and the keyboard never sends a brake tap', () => {
		expect(MAP.ShiftLeft).toBeUndefined(); expect(MAP.ShiftRight).toBeUndefined();
		for (const code of Object.keys(MAP)) expect(valuesOf(new Set([code])).brake).toBe(0);
	});
	it('W does not accelerate by itself, only through nitro', () => {
		const empty = car(50, { bar: 0 }); run(empty.c, empty.w, P, 2, keys({ w: true }));
		expect(empty.c.v).toBeLessThan(50*KMH);
		const full = car(50, { bar: 1 }); run(full.c, full.w, P, 1, keys({ w: true }));
		expect(full.c.burning).toBe(true); expect(full.c.v).toBeGreaterThan(65*KMH);
	});
});

describe('S drifts', () => {
	it('with Q held, steering, above the drift minimum: a drift starts and no brake force is applied', () => {
		const a = car(100), b = car(100);
		let started = false, braked = false;
		run(a.c, a.w, P, 1, keys({ q: true, s: true, steer: 1 }), (c) => { started ||= c.drifting; braked ||= c.drifting && c.keyBrake > 0; });
		run(b.c, b.w, P, 1, keys({ q: true, space: true, steer: 1 }));
		expect(started).toBe(true); expect(braked).toBe(false);
		expect(a.c.v).toBeCloseTo(b.c.v, 6); // exactly the same drift as with Space
		expect(a.c.x).toBeCloseTo(b.c.x, 6);
	});
	it('with W held instead of Q', () => {
		const { c, w } = car(100, { bar: 1 }); let started = false;
		run(c, w, P, .5, keys({ w: true, s: true, steer: -1 }), (car) => { started ||= car.drifting; });
		expect(started).toBe(true);
	});
	it('on dirt from 45 km/h', () => {
		const { c, w } = car(50, { grip: .7 }); let started = false;
		run(c, w, P, .3, keys({ q: true, s: true, steer: 1 }), (car) => { started ||= car.drifting; });
		expect(started).toBe(true);
	});
});

describe('S brakes in every other case', () => {
	const brakes = (kmh, input, seconds = .5) => {
		const { c, w } = car(kmh); let drifted = false;
		run(c, w, P, seconds, input, (car) => { drifted ||= car.drifting; });
		return { drifted, lost: kmh - c.v/KMH };
	};
	const full = P.brake*.5*3.6; // km/h lost in half a second of full braking, before drag
	it('Q and W released', () => { const r = brakes(100, keys({ s: true, steer: 1 })); expect(r.drifted).toBe(false); expect(r.lost).toBeGreaterThan(.9*full); });
	it('driving straight with Q held', () => { const r = brakes(100, keys({ q: true, s: true })); expect(r.drifted).toBe(false); expect(r.lost).toBeGreaterThan(.8*full); });
	it('below the drift minimum, even with Q held and steering', () => { const r = brakes(55, keys({ q: true, s: true, steer: 1 }), .3); expect(r.drifted).toBe(false); expect(r.lost).toBeGreaterThan(.8*P.brake*.3*3.6); });
	it('held at a standstill, it reverses; with Q held too, the car holds still', () => {
		const { c, w } = car(0); run(c, w, P, 1.5, keys({ s: true }));
		expect(c.v).toBeLessThan(-1);
		const h = car(0); run(h.c, h.w, P, 1.5, keys({ q: true, s: true }));
		expect(Math.abs(h.c.v)).toBeLessThan(.5);
	});
});

describe('S between braking and drifting', () => {
	it('pressing S on a straight and then steering with Q held turns the braking into a drift', () => {
		const { c, w } = car(120); let vAtTurn = 0, startedAt = null, brakedInDrift = false;
		run(c, w, P, 1.2, (car, t) => keys({ q: true, s: true, steer: t < .3 ? 0 : 1 }), (car, t) => {
			if (t < .3) { expect(car.drifting).toBe(false); vAtTurn = car.v; }
			if (car.drifting) { startedAt ??= t; brakedInDrift ||= car.keyBrake > 0; }
		});
		expect(vAtTurn).toBeLessThan(105*KMH); // it was braking
		expect(startedAt).not.toBeNull(); expect(startedAt).toBeLessThan(.4);
		expect(brakedInDrift).toBe(false);
	});
	it('a drift that ends with S still down does not brake, until S is pressed again', () => {
		const { c, w } = car(110); let ended = null, worst = 0, vEnd = 0;
		const input = (car, t) => keys({ q: true, s: !(t > 1.8 && t < 1.9), steer: t < .8 ? 1 : 0 });
		run(c, w, P, 2.2, input, (car, t) => {
			if (ended === null && t > .8 && !car.drifting) { ended = t; vEnd = car.v; }
			if (ended !== null && t < 1.8) worst = Math.max(worst, car.keyBrake, car.drifting ? 1 : 0);
		});
		expect(ended).not.toBeNull(); expect(worst).toBe(0); // no brake and no new drift while S stays down
		expect(c.keyBrake).toBe(1); // pressed again: it brakes
		expect(vEnd).toBeGreaterThan(70*KMH);
	});
	it('a drift that ends with S still down brakes once Q and W are both let go', () => {
		const { c, w } = car(110); let ended = null, keyBrakeBefore = 0;
		run(c, w, P, 1.6, (car, t) => keys({ q: t < 1.3, s: true, steer: t < .8 ? 1 : 0 }), (car, t) => {
			if (ended === null && t > .8 && !car.drifting) ended = t;
			if (ended !== null && t < 1.3) keyBrakeBefore = Math.max(keyBrakeBefore, car.keyBrake);
		});
		expect(ended).not.toBeNull(); expect(keyBrakeBefore).toBe(0);
		expect(c.keyBrake).toBe(1);
	});
	it('letting go of Q and W during a drift with S down ends the drift cleanly, then brakes', () => {
		const { c, w } = bendCar(110, 0); const events = []; let endAt = null, vEnd = 0;
		run(c, w, P, 1.6, (car, t) => keys({ q: t < 1.2, s: true, steer: 1 }), (car, t) => {
			events.push(...car.events.map((e) => e.type)); car.events.length = 0;
			if (endAt === null && t >= 1.2 && !car.drifting) { endAt = t; vEnd = car.v; }
		});
		expect(endAt).not.toBeNull(); expect(endAt).toBeLessThan(1.2 + 2*DT);
		expect(events).toContain('goodDrift'); expect(events).not.toContain('driftLost');
		expect(c.bar).toBeGreaterThan(.08); // the gain banked
		expect(c.keyBrake).toBe(1); expect(c.drifting).toBe(false);
		expect(vEnd - c.v).toBeGreaterThan(.7*P.brake*.35); // then it brakes
	});
	it('the gamepad brake tap still starts a drift', () => {
		const { c, w } = car(100); let started = false;
		run(c, w, P, .6, (car, t) => ({ analog: true, throttle: 1, steer: .8, brake: t > .1 && t < .2 ? 1 : 0 }), (car) => { started ||= car.drifting; });
		expect(started).toBe(true);
	});
});
