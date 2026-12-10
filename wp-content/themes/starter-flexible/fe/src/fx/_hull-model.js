// The hull shared by the scan / wire / reel effects (hull-2d.js, hull-gl.js):
// a parametric stand-in, and the reader for a real hull's extracted lines
// (assets/data/hull-kh2.json) in the same model units.

export const L = 2.4; // hull proportions in model units
export const B = 0.62;
export const D = 0.36;
export const CYCLE = 14; // seconds per scan → CAD loop

/** Half-breadth at station u (0 aft … 1 bow): fuller aft, fine at the bow. */
function halfBreadth(u) {
	const s = 2 * u - 1;
	const p = s > 0 ? 1.7 : 4;
	return (B / 2) * Math.max(0, 1 - Math.abs(s) ** p);
}
/** Depth to the sheer: rises toward the bow. */
function sheer(u) {
	return D * (1 + 0.35 * Math.max(0, (u - 0.6) / 0.4) ** 2);
}
/** Section fullness: a V forward, a round bilge amidships and aft. */
function fullness(u) {
	return 2.6 - 1.8 * Math.max(0, (u - 0.55) / 0.45);
}
/** A point on the hull: u along, z up from the keel (0..1 of sheer), side ±1. */
function hullPoint(u, zf, side) {
	const z = zf * sheer(u);
	const y = halfBreadth(u) * Math.min(1, (zf * 1.05) ** (1 / fullness(u))) * side;
	return [(u - 0.5) * L, y, z - D * 0.55];
}

export function buildCloud(n) {
	const pts = [];
	for (let i = 0; i < n; i++) {
		const u = Math.random();
		const zf = Math.random() ** 0.8;
		const side = Math.random() < 0.5 ? -1 : 1;
		const [x, y, z] = hullPoint(u, zf, side);
		pts.push({ x, y, z, n: [(Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)] });
	}
	return pts;
}

export function buildCurves() {
	const curves = [];
	// Stations: one closed section each (port keel → sheer, starboard).
	for (let k = 1; k <= 11; k++) {
		const u = k / 12;
		const c = [];
		for (let j = 20; j >= 0; j--) c.push(hullPoint(u, j / 20, -1));
		for (let j = 1; j <= 20; j++) c.push(hullPoint(u, j / 20, 1));
		curves.push({ kind: 'station', pts: c });
	}
	// Waterlines and the sheer line, both sides.
	for (const zf of [0.2, 0.4, 0.6, 0.8, 1]) {
		for (const side of [-1, 1]) {
			const c = [];
			for (let j = 0; j <= 48; j++) c.push(hullPoint(j / 48, zf, side));
			curves.push({ kind: zf === 1 ? 'sheer' : 'wl', pts: c });
		}
	}
	// Keel / stem profile.
	const keel = [];
	for (let j = 0; j <= 48; j++) keel.push(hullPoint(j / 48, 0, 1));
	curves.push({ kind: 'keel', pts: keel });
	return curves;
}

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const ease = (v) => v * v * (3 - 2 * v);


/** Reel colours along the hull, marine → aqua (bright end of the brand). */
export const REEL = [[10, 114, 200], [40, 140, 225], [77, 163, 232], [20, 200, 200], [150, 235, 235]];
export function reelColour(x, z) {
	const f = Math.max(0, Math.min(0.999, (x / L + 0.5) * 0.9 + (z / D) * 0.12 + 0.03)) * (REEL.length - 1);
	const a = REEL[Math.floor(f)];
	const b = REEL[Math.floor(f) + 1];
	const k = f - Math.floor(f);
	return a.map((c, j) => Math.round(c + (b[j] - c) * k));
}

/** A real hull's lines (normalised JSON) in model units: cloud and curves. */
export function fromHullData(data) {
	const K = L;
	const map = ([x, y, z]) => [x * K, y * K, z * K - 0.3];
	const mirror = (a) => a.map(([x, y, z]) => [x, -y, z]);
	const cloud = data.cloud.map((q, i) => {
		const [x, y, z] = map([q[0], q[1] * (i % 2 ? -1 : 1), q[2]]);
		return { x, y, z, n: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5] };
	});
	const curves = [];
	for (const st of data.stations) curves.push({ kind: 'station', pts: [...mirror(st.pts).reverse(), ...st.pts].map(map) });
	for (const wl of data.waterlines) {
		curves.push({ kind: 'wl', pts: wl.pts.map(map) });
		curves.push({ kind: 'wl', pts: mirror(wl.pts).map(map) });
	}
	for (const e of data.edges) {
		curves.push({ kind: 'sheer', pts: e.map(map) });
		curves.push({ kind: 'sheer', pts: mirror(e).map(map) });
	}
	return { cloud, curves };
}
