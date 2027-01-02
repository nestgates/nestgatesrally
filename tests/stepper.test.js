// The fixed step loop: steady rate, capped catch up, and no input lost in a stall
import { describe, it, expect } from 'vitest';
import { createStepper } from '../src/driving/stepper.js';

const counter = () => { const seen = []; const st = createStepper({ input: { k: 0 }, step: (dt, inp) => seen.push(inp.k) }); return { st, seen }; };

describe('stepper', () => {
	it('runs 120 steps per second of real time', () => {
		const { st, seen } = counter();
		for (let f = 0; f <= 60; f++) st.advance(f*1000/60);
		expect(seen.length).toBe(120);
	});
	it('caps catch up after a stall and drops the rest', () => {
		const { st, seen } = counter();
		st.advance(0); st.advance(2000);
		expect(seen.length).toBe(12);
		st.advance(2000 + 1000/60);
		expect(seen.length).toBe(14);
	});
	it('a key pressed during slow frames still arrives', () => {
		const { st, seen } = counter();
		st.advance(0);
		for (let f = 1; f <= 10; f++) { if (f === 3) st.push(f*300 - 10, (inp) => { inp.k = 1; }); st.advance(f*300); } // 300 ms frames
		expect(seen.includes(1)).toBe(true);
		expect(seen.at(-1)).toBe(1);
	});
	it('online a slow picture is caught up in full, so the car keeps to the shared clock', () => {
		const { st, seen } = counter(); st.most = 180;
		st.advance(0); st.advance(1000); expect(seen.length).toBe(120);
	});
	it('after a pause it carries on without catching up', () => {
		const { st, seen } = counter();
		st.advance(0); st.advance(500); const n = seen.length;
		st.resync(10000); st.advance(10000 + 1000/120 + .01);
		expect(seen.length - n).toBe(1);
	});
});
