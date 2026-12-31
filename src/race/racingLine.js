// The racing line: a smooth path through the corridor between the barriers, and the fastest speed along it.
// Pure numbers, no three.js. d is metres right of the middle, as everywhere else.
const { abs, sqrt, min, max, round, hypot, cos, sin } = Math;

// road: from trackModel. margin: how far from the middle the line may go (the car's middle, not its side): 0.8 m inside the edge
export function racingLine(road, P, { margin = road.width/2 - .8, passes = [[16, 600], [8, 600], [4, 800], [2, 800]] } = {}) {
	const L = road.length, n = round(L/2), step = L/n;
	const wrap = (i) => ((i % n) + n) % n;
	const cx = new Float64Array(n), cz = new Float64Array(n), nx = new Float64Array(n), nz = new Float64Array(n);
	for (let i = 0; i < n; i++) {
		const s = i*step, [x, , z] = road.at(s, 0), th = road.heading(s);
		cx[i] = x; cz[i] = z; nx[i] = -sin(th); nz[i] = cos(th);
	}
	// the smoothest line through the corridor: each point moves to where its neighbours bend the least
	// (the fourth difference), coarse first, then fine, and never past the margin
	const d = new Float64Array(n);
	const X = (i) => cx[wrap(i)] + nx[wrap(i)]*d[wrap(i)], Z = (i) => cz[wrap(i)] + nz[wrap(i)]*d[wrap(i)];
	for (const [k, iters] of passes) for (let it = 0; it < iters; it++) for (let i = 0; i < n; i++) {
		const mx = (-X(i - 2*k) + 4*X(i - k) + 4*X(i + k) - X(i + 2*k))/6, mz = (-Z(i - 2*k) + 4*Z(i - k) + 4*Z(i + k) - Z(i + 2*k))/6;
		const want = (mx - cx[i])*nx[i] + (mz - cz[i])*nz[i];
		d[i] = max(-margin, min(margin, d[i] + .5*(want - d[i])));
	}
	// curvature of the line over 10 m, signed: positive turns right
	const px = (i) => cx[wrap(i)] + nx[wrap(i)]*d[wrap(i)], pz = (i) => cz[wrap(i)] + nz[wrap(i)]*d[wrap(i)];
	const kap = new Float64Array(n), K = 3;
	for (let i = 0; i < n; i++) {
		const ax = px(i - K), az = pz(i - K), bx = px(i), bz = pz(i), qx = px(i + K), qz = pz(i + K);
		const cross = (bx - ax)*(qz - bz) - (bz - az)*(qx - bx), la = hypot(bx - ax, bz - az), lb = hypot(qx - bx, qz - bz), lc = hypot(qx - ax, qz - az);
		kap[i] = 2*cross/max(la*lb*lc, 1e-6);
	}
	const read = (A, s) => { s = ((s % L) + L) % L/step; const i = Math.floor(s), f = s - i; return A[wrap(i)]*(1 - f) + A[wrap(i + 1)]*f; };
	return { n, step, d, kap, offset: (s) => read(d, s), curvature: (s) => read(kap, s), read, wrap };
}

// The fastest speed along the line for a car that uses a share `grip` of the cornering grip, from the corner limits
// with braking before them and the engine after them. Two laps round, so the start and end agree.
export function speedProfile(road, line, P, surf, { grip = 1, brake = .8, top = P.vTop } = {}) {
	const { n, step, kap, wrap } = line, v = new Float64Array(n), room = new Float64Array(n);
	for (let i = 0; i < n; i++) {
		const s = i*step, g = surf ? surf.sample(s, line.d[i], ...road.at(s, line.d[i]).filter((_, k) => k !== 1)).grip : 1;
		const aLs = P.aLat*(1 - P.dirtGripCut*Math.max(0, Math.min(1, (1 - g)/.3)))*grip;
		const k = max(abs(kap[wrap(i - 1)]), abs(kap[i]), abs(kap[wrap(i + 1)]));
		const corner = sqrt(aLs/max(k, 1e-5));
		v[i] = min(top, corner); room[i] = min(P.vNitroTop, corner);
	}
	// corner limits with braking before them, no engine: what the road ahead allows, for deciding on nitro
	for (let lap = 0; lap < 2; lap++) for (let i = n - 1; i >= -1; i--) { const a = wrap(i + 1), b = wrap(i); room[b] = min(room[b], sqrt(room[a]*room[a] + 2*P.brake*brake*step)); }
	const engine = (u) => P.accel*max(0, 1 - (u/P.vTop)**P.powK) - P.coastA - P.coastB*u*u;
	for (let lap = 0; lap < 2; lap++) {
		for (let i = 1; i <= n; i++) { const a = wrap(i - 1), b = wrap(i); v[b] = min(v[b], sqrt(v[a]*v[a] + 2*max(.3, engine(v[a]))*step)); }
		for (let i = n - 1; i >= -1; i--) { const a = wrap(i + 1), b = wrap(i); v[b] = min(v[b], sqrt(v[a]*v[a] + 2*P.brake*brake*step)); }
	}
	return { v, room, at: (s) => line.read(v, s), roomAt: (s) => line.read(room, s) };
}
