// The road as numbers, without three.js, so the driving runs and is tested in Node.
// catmullRom() is a line by line port of three's CatmullRomCurve3 ('centripetal'),
// Curve.getLengths (200 divisions) and Curve.getSpacedPoints, so the road here sits
// exactly where race.js track() draws it. tests/trackParity.test.js checks that.
//
// Angles: race.js headings are a = atan2(-dz, dx). The driving code uses right
// positive angles th = -a, with direction (cos th, sin th) in (x, z).

const { floor, ceil, abs, atan2, sin, cos, hypot, sqrt, round, min, max } = Math;
export const wrapAngle = (a) => atan2(sin(a), cos(a));
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const smoothstep = (a, b, x) => { x = clamp((x - a)/(b - a)); return x*x*(3 - 2*x); };
export const mix = (a, b, t) => a + (b - a)*t;

function poly(x0, x1, x2, x3, dt0, dt1, dt2, w) {
	let t1 = (x1 - x0)/dt0 - (x2 - x0)/(dt0 + dt1) + (x2 - x1)/dt1;
	let t2 = (x2 - x1)/dt1 - (x3 - x1)/(dt1 + dt2) + (x3 - x2)/dt2;
	t1 *= dt1; t2 *= dt1;
	const c0 = x1, c1 = t1, c2 = -3*x1 + 3*x2 - 2*t1 - t2, c3 = 2*x1 - 2*x2 + t1 + t2;
	const w2 = w*w, w3 = w2*w;
	return c0 + c1*w + c2*w2 + c3*w3;
}
const dist2 = (a, b) => { const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; return dx*dx + dy*dy + dz*dz; };

// points: [x, height, z]. Returns { samples, length } as race.js track() builds them
export function catmullRom(points, closed = true) {
	const l = points.length;
	const point = (t) => {
		const p = (l - (closed ? 0 : 1))*t;
		let i = floor(p), w = p - i;
		if (closed) i += i > 0 ? 0 : (floor(abs(i)/l) + 1)*l;
		else if (w === 0 && i === l - 1) { i = l - 2; w = 1; }
		const p0 = closed || i > 0 ? points[(i - 1) % l] : points[0].map((v, k) => v - points[1][k] + v);
		const p1 = points[i % l], p2 = points[(i + 1) % l];
		const p3 = closed || i + 2 < l ? points[(i + 2) % l] : points[l - 1].map((v, k) => v - points[l - 2][k] + v);
		let dt0 = Math.pow(dist2(p0, p1), .25), dt1 = Math.pow(dist2(p1, p2), .25), dt2 = Math.pow(dist2(p2, p3), .25);
		if (dt1 < 1e-4) dt1 = 1.0;
		if (dt0 < 1e-4) dt0 = dt1;
		if (dt2 < 1e-4) dt2 = dt1;
		return [0, 1, 2].map((k) => poly(p0[k], p1[k], p2[k], p3[k], dt0, dt1, dt2, w));
	};
	const divisions = 200, arc = [0];
	let last = point(0), sum = 0;
	for (let p = 1; p <= divisions; p++) { const c = point(p/divisions); sum += sqrt(dist2(c, last)); arc.push(sum); last = c; }
	const uToT = (u) => {
		const il = arc.length, target = u*arc[il - 1];
		let low = 0, high = il - 1, i = 0;
		while (low <= high) {
			i = floor(low + (high - low)/2);
			const c = arc[i] - target;
			if (c < 0) low = i + 1; else if (c > 0) high = i - 1; else { high = i; break; }
		}
		i = high;
		if (arc[i] === target) return i/(il - 1);
		return (i + (target - arc[i])/(arc[i + 1] - arc[i]))/(il - 1);
	};
	const length = sum, n = ceil(length/2), samples = [];
	for (let d = 0; d <= n; d++) samples.push(point(uToT(d/n)));
	return { samples, length };
}

// samples: n + 1 points [x, y, z], evenly spaced by length/n, as getSpacedPoints gives them
export function roadFromSamples(samples, length, { closed = true, width = 14 } = {}) {
	const n = samples.length - 1, step = length/n;
	const wrap = (i) => closed ? (i % n + n) % n : clamp(i, 0, n);
	const X = new Float64Array(n + 1), Y = new Float64Array(n + 1), Z = new Float64Array(n + 1);
	samples.forEach(([x, y, z], i) => { X[i] = x; Y[i] = y; Z[i] = z; });
	// tangents as race.js makes them: next minus previous, normalised in 3D
	const TX = new Float64Array(n + 1), TZ = new Float64Array(n + 1);
	for (let i = 0; i <= n; i++) {
		const a = wrap(i + 1), b = wrap(i - 1), dx = X[a] - X[b], dy = Y[a] - Y[b], dz = Z[a] - Z[b], k = hypot(dx, dy, dz) || 1;
		TX[i] = dx/k; TZ[i] = dz/k;
	}
	const wrapS = (s) => closed ? ((s % length) + length) % length : clamp(s, 0, length);
	const read = (A, s) => { s *= n/length; const i = floor(s); const a = A[wrap(i)], b = A[wrap(i + 1)]; return a + (b - a)*(s - i); };
	const headingRace = (s) => atan2(-read(TZ, s), read(TX, s));
	const heading = (s) => -headingRace(s); // right positive
	const height = (s) => read(Y, s);
	const at = (s, d = 0) => { const a = headingRace(s); return [read(X, s) + sin(a)*d, read(Y, s), read(Z, s) + cos(a)*d]; };
	const grade = (s) => (height(s + 1.4) - height(s - 1.4))/2.8;
	// curvature over 24 m, for the nitro bend factor
	const K = new Float64Array(n + 1), span = 6;
	for (let i = 0; i <= n; i++) {
		const a = wrap(i + span), b = wrap(i - span);
		K[i] = wrapAngle(atan2(TZ[a], TX[a]) - atan2(TZ[b], TX[b]))/(2*span*step);
	}
	const curvature = (s) => read(K, s);
	// local search from the last known s: only a few samples either side
	const locate = (x, z, guess) => {
		const g = round(wrapS(guess)/step);
		let best = g, q = Infinity;
		for (let k = -14; k <= 14; k++) {
			const i = wrap(g + k), d = (X[i] - x)**2 + (Z[i] - z)**2;
			if (d < q) { q = d; best = i; }
		}
		let s = best*step;
		for (let it = 0; it < 6; it++) { // project onto the line at s until it settles
			const [cx, , cz] = at(s), th = heading(s), tx = cos(th), tz = sin(th);
			const ds = (x - cx)*tx + (z - cz)*tz;
			s = wrapS(s + ds);
			if (abs(ds) < 1e-4) break;
		}
		const [cx, , cz] = at(s), th = heading(s);
		const d = -(x - cx)*sin(th) + (z - cz)*cos(th);
		return { s, d };
	};
	return { length, width, closed, n, step, wrapS, heading, height, at, grade, curvature, locate };
}

export function roadFromPoints(points, options = {}) {
	const { samples, length } = catmullRom(points, options.closed ?? true);
	return roadFromSamples(samples, length, options);
}

// Simple test roads: segments of { len } straights and { r, angle } arcs (degrees, positive right)
export function pathRoad(segments, { grade = 0, closed = false, width = 14, start = [0, 0], heading = 0 } = {}) {
	const pieces = []; let x = start[0], z = start[1], th = heading, total = 0;
	for (const seg of segments) {
		const len = seg.len ?? abs(seg.r*seg.angle*Math.PI/180);
		pieces.push({ ...seg, x, z, th, from: total, len });
		if (seg.r) { const k = Math.sign(seg.angle)/seg.r, dth = k*len; x += (sin(th + dth) - sin(th))/k; z += (-cos(th + dth) + cos(th))/k; th += dth; }
		else { x += cos(th)*len; z += sin(th)*len; }
		total += len;
	}
	const pointAt = (s) => {
		const p = pieces.find((q) => s <= q.from + q.len + 1e-9) ?? pieces.at(-1), u = s - p.from;
		if (!p.r) return [p.x + cos(p.th)*u, grade*s, p.z + sin(p.th)*u];
		const k = Math.sign(p.angle)/p.r, t = p.th + k*u;
		return [p.x + (sin(t) - sin(p.th))/k, grade*s, p.z + (-cos(t) + cos(p.th))/k];
	};
	const n = ceil(total/2), samples = [];
	for (let i = 0; i <= n; i++) samples.push(pointAt(i*total/n));
	return roadFromSamples(samples, total, { closed, width });
}
