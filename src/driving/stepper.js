// Fixed 120 steps per second, independent of the picture. Input events carry their own time,
// so a step sees exactly the keys that were down at its start, at any picture rate.
export function createStepper({ dt = 1/120, maxSteps = 12, step, input = {} }) {
	let simTime = 0, offset = null, alpha = 0;
	const queue = []; // { real: ms timestamp, apply(input) }. Kept in real time: when a stall drops time, waiting events move with it
	return {
		dt, input,
		// the most steps in one picture. Online it is higher: the race does not wait for a slow computer, so its car catches up
		get most() { return maxSteps; }, set most(n) { maxSteps = n; },
		get time() { return simTime; },
		get alpha() { return alpha; },
		// realMs: the event's timestamp, on the same clock as advance()
		push(realMs, apply) {
			if (offset === null) offset = realMs;
			queue.push({ real: realMs, apply });
		},
		// after a pause: carry on from here, with no catching up
		resync(realMs) { if (offset !== null) offset = realMs - simTime*1000; },
		// realMs: now. Returns how many steps ran
		advance(realMs) {
			if (offset === null) offset = realMs;
			const target = (realMs - offset)/1000;
			let n = 0;
			while (simTime + dt <= target + 1e-9 && n < maxSteps) {
				while (queue.length && (queue[0].real - offset)/1000 <= simTime + 1e-9) queue.shift().apply(input);
				step(dt, input);
				simTime += dt; n++;
			}
			if (simTime + dt <= target) offset += (target - simTime)*1000; // a stall: drop the time, do not catch up
			alpha = Math.min(1, Math.max(0, ((realMs - offset)/1000 - simTime)/dt));
			return n;
		},
	};
}
