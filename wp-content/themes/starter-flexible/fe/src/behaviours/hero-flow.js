// The home hero's backdrop: one hull, KH2, in side elevation across the whole
// screen — its stations, waterlines and edges cut from the Rhino model
// (assets/data/hull-kh2.json, made by tools/hull/extract-hull.py); a
// parametric hull stands in until that file arrives. Hull only: no
// superstructure.
//
// It draws itself on arrival (stations stern to bow, then waterlines and
// edges), then rides a slight swell over rippling water with a faint
// reflection; a bar of light scans along it, lighting the stations it
// crosses; points of light run aft along the waterlines; station numbers sit
// under the baseline and the length and depth are annotated in turn.
// Decorative only: it does not answer the pointer.
//
// ~30 fps, only on screen in a visible tab; drawn complete and still without
// motion.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-hero-flow]';

const FRAME_MS = 1000 / 30;

// Hull, length 1 (u: 0 transom … 1 stem).
const B = 0.3;
const D = 0.15;
const halfBreadth = (u) => {
	const s = 2 * u - 1;
	return s > 0 ? (B / 2) * Math.max(0, 1 - s ** 1.8) : (B / 2) * (1 - 0.45 * (-s) ** 3.2);
};
const sheer = (u) => D * (1 + 0.5 * Math.max(0, (u - 0.5) / 0.5) ** 2 + 0.1 * (1 - u) ** 2);
const bottom = (u) => {
	if (u > 0.82) return sheer(1) * ((u - 0.82) / 0.18) ** 1.7; // stem rising
	if (u < 0.06) return D * 0.3 * (1 - u / 0.06); // transom
	return 0;
};
const full = (u) => 2.5 - 1.7 * Math.max(0, (u - 0.5) / 0.5); // round bilge → V bow
/** A point on the hull: f 0 keel … 1 sheer, side ±1. Model axes: x along, y across, z up. */
const hull = (u, f, side) => {
	const zb = bottom(u);
	const z = zb + f * (sheer(u) - zb);
	const y = side * halfBreadth(u) * Math.min(1, (f * 1.03) ** (1 / full(u)));
	return [u - 0.5, y, z];
};

/** Polylines making the vessel, each tagged with what it is. */
function buildModel() {
	const lines = [];
	const add = (kind, pts, u = null) => lines.push({ kind, pts, u });
	// Stations.
	for (let k = 1; k <= 13; k++) {
		const u = k / 14;
		const pts = [];
		for (let j = 18; j >= 0; j--) pts.push(hull(u, j / 18, -1));
		for (let j = 1; j <= 18; j++) pts.push(hull(u, j / 18, 1));
		add('station', pts, u);
	}
	// Waterlines and sheer, both sides; keel and stem.
	for (const f of [0.22, 0.45, 0.7]) for (const side of [-1, 1]) {
		const pts = [];
		for (let j = 0; j <= 64; j++) pts.push(hull(j / 64, f, side));
		add('wl', pts);
	}
	for (const side of [-1, 1]) {
		const pts = [];
		for (let j = 0; j <= 64; j++) pts.push(hull(j / 64, 1, side));
		add('sheer', pts);
		// Bulwark rail just above the sheer, with a few posts.
		const rail = [];
		for (let j = 3; j <= 60; j++) {
			const [x, y, z] = hull(j / 64, 1, side);
			rail.push([x, y * 0.98, z + D * 0.22]);
		}
		add('rail', rail);
		for (let j = 6; j <= 58; j += 6) {
			const [x, y, z] = hull(j / 64, 1, side);
			add('rail', [[x, y, z], [x, y * 0.98, z + D * 0.22]]);
		}
	}
	const keel = [];
	for (let j = 0; j <= 64; j++) keel.push(hull(j / 64, 0, 1));
	add('sheer', keel);
	// Transom.
	const tr = [];
	for (let j = 0; j <= 18; j++) tr.push(hull(0, j / 18, -1));
	add('station', tr.reverse(), 0);
	const tr2 = [];
	for (let j = 0; j <= 18; j++) tr2.push(hull(0, j / 18, 1));
	add('station', tr2, 0);
	add('sheer', [hull(0, 1, -1), hull(0, 1, 1)]);

	// Wheelhouse: a box on deck, a window band, a roof with a little overhang.
	const u0 = 0.27;
	const u1 = 0.47;
	const deck = Math.max(sheer(u0), sheer(u1));
	const hw = halfBreadth(0.37) * 0.68;
	const H = D * 0.8;
	const box = (a0, a1, w, z0, z1) => {
		const c = [
			[a0 - 0.5, -w, z0], [a1 - 0.5, -w, z0], [a1 - 0.5, w, z0], [a0 - 0.5, w, z0],
			[a0 - 0.5, -w, z1], [a1 - 0.5, -w, z1], [a1 - 0.5, w, z1], [a0 - 0.5, w, z1],
		];
		const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
		for (const [i, j] of E) add('house', [c[i], c[j]]);
	};
	box(u0, u1, hw, deck, deck + H);
	box(u0 - 0.012, u1 + 0.018, hw * 1.08, deck + H, deck + H * 1.06); // roof
	for (const side of [-1, 1]) add('window', [[u0 - 0.5, side * hw, deck + H * 0.62], [u1 - 0.5, side * hw, deck + H * 0.62]]);
	add('window', [[u1 - 0.5, -hw, deck + H * 0.62], [u1 - 0.5, hw, deck + H * 0.62]]);
	for (let k = 1; k < 4; k++) {
		const y = -hw + (2 * hw * k) / 4;
		add('window', [[u1 - 0.5, y, deck + H * 0.62], [u1 - 0.5, y, deck + H * 0.92]]);
	}
	add('window', [[u1 - 0.5, -hw, deck + H * 0.92], [u1 - 0.5, hw, deck + H * 0.92]]);

	// Mast, cross-tree, boom and stays.
	const um = 0.6;
	const zm = sheer(um);
	const top = zm + D * 2.4;
	add('mast', [[um - 0.5, 0, zm], [um - 0.5, 0, top]]);
	add('mast', [[um - 0.5, -B * 0.22, top - D * 0.7], [um - 0.5, B * 0.22, top - D * 0.7]]);
	add('mast', [[um - 0.5, 0, zm + D * 0.9], [um - 0.5 - 0.17, 0, zm + D * 0.35]]);
	add('stay', [[um - 0.5, 0, top], hull(0.985, 1, 1)]);
	add('stay', [[um - 0.5, 0, top], [u1 - 0.5, 0, deck + H * 1.06]]);
	for (const side of [-1, 1]) add('stay', [[um - 0.5, side * B * 0.22, top - D * 0.7], hull(um - 0.02, 1, side)]);
	// Wheelhouse mast with a light.
	add('mast', [[u0 + 0.05 - 0.5, 0, deck + H * 1.06], [u0 + 0.05 - 0.5, 0, deck + H * 1.9]]);
	return lines;
}

/** The vessel from the extracted hull: same line kinds as buildModel(). */
function buildFromHull(data) {
	const lines = [];
	const add = (kind, pts, u = null) => lines.push({ kind, pts, u });
	const mirror = (pts) => pts.map(([x, y, z]) => [x, -y, z]);
	// Deck edge per station (its highest point), for the parts set on deck.
	const tops = data.stations
		.map((st) => {
			const top = st.pts.reduce((a, p) => (p[2] > a[2] ? p : a), st.pts[0]);
			return { x: st.u - 0.5, y: top[1], z: top[2] };
		})
		.sort((a, b) => a.x - b.x);
	const at = (x, key) => {
		if (x <= tops[0].x) return tops[0][key];
		for (let i = 1; i < tops.length; i++) {
			if (x <= tops[i].x) {
				const k = (x - tops[i - 1].x) / (tops[i].x - tops[i - 1].x);
				return tops[i - 1][key] + (tops[i][key] - tops[i - 1][key]) * k;
			}
		}
		return tops[tops.length - 1][key];
	};

	for (const st of data.stations) add('station', [...mirror(st.pts).reverse(), ...st.pts], st.u);
	for (const wl of data.waterlines) {
		add('wl', wl.pts);
		add('wl', mirror(wl.pts));
	}
	for (const e of data.edges) {
		add('sheer', e);
		add('sheer', mirror(e));
	}
	// Bulwark rail and posts along the deck edge.
	for (const side of [-1, 1]) {
		const rail = [];
		for (let j = 2; j <= 58; j++) {
			const x = -0.5 + j / 60;
			rail.push([x, side * at(x, 'y') * 0.98, at(x, 'z') + 0.035]);
		}
		add('rail', rail);
		for (let j = 4; j <= 56; j += 5) {
			const x = -0.5 + j / 60;
			add('rail', [[x, side * at(x, 'y'), at(x, 'z')], [x, side * at(x, 'y') * 0.98, at(x, 'z') + 0.035]]);
		}
	}
	// Wheelhouse aft of amidships, mast forward of it.
	const x0 = -0.2;
	const x1 = -0.02;
	const deck = Math.max(at(x0, 'z'), at(x1, 'z'));
	const hw = at((x0 + x1) / 2, 'y') * 0.66;
	const H = 0.1;
	const box = (a0, a1, w, z0, z1) => {
		const c = [
			[a0, -w, z0], [a1, -w, z0], [a1, w, z0], [a0, w, z0],
			[a0, -w, z1], [a1, -w, z1], [a1, w, z1], [a0, w, z1],
		];
		for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) add('house', [c[i], c[j]]);
	};
	box(x0, x1, hw, deck, deck + H);
	box(x0 - 0.012, x1 + 0.018, hw * 1.08, deck + H, deck + H * 1.06);
	const zw = deck + H * 0.6;
	const zt = deck + H * 0.92;
	for (const side of [-1, 1]) add('window', [[x0, side * hw, zw], [x1, side * hw, zw]]);
	add('window', [[x1, -hw, zw], [x1, hw, zw]]);
	add('window', [[x1, -hw, zt], [x1, hw, zt]]);
	for (let k = 1; k < 4; k++) {
		const y = -hw + (2 * hw * k) / 4;
		add('window', [[x1, y, zw], [x1, y, zt]]);
	}
	const xm = 0.12;
	const zm = at(xm, 'z');
	const top = zm + 0.26;
	add('mast', [[xm, 0, zm], [xm, 0, top]]);
	add('mast', [[xm, -0.06, top - 0.06], [xm, 0.06, top - 0.06]]);
	add('mast', [[xm, 0, zm + 0.1], [xm - 0.16, 0, zm + 0.04]]);
	add('stay', [[xm, 0, top], [0.49, 0, at(0.49, 'z')]]);
	add('stay', [[xm, 0, top], [x1, 0, deck + H * 1.06]]);
	for (const side of [-1, 1]) add('stay', [[xm, side * 0.06, top - 0.06], [xm - 0.02, side * at(xm, 'y'), at(xm, 'z')]]);
	add('mast', [[x0 + 0.05, 0, deck + H * 1.06], [x0 + 0.05, 0, deck + H * 1.9]]);
	const Lm = data.meta?.L_m || 25;
	return {
		lines,
		lamp: [xm, 0, top],
		zc: 0.12,
		B: at(0, 'y') * 2,
		wl: 0.09,
		dims: { L: Lm, B: data.meta?.B_m || at(0, 'y') * 2 * Lm, D: at(0, 'z') * Lm, deck: at(0, 'z'), bowDeck: at(0.3, 'z') },
	};
}

export default function heroFlow(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const HULL = ['station', 'wl', 'sheer'];
	let model = buildModel().filter((l) => HULL.includes(l.kind));
	// Parametric stand-in: lamp position and the plane the water lies on.
	let vessel = { lamp: [0.6 - 0.5, 0, sheer(0.6) + D * 2.4], zc: D * 0.6, B, wl: D * 0.55, dims: null };
	// Seconds since the current model appeared: drives the build-up.
	let age = 0;
	const particles = Array.from({ length: 14 }, (_, i) => ({ line: i, s: Math.random(), v: 0.05 + Math.random() * 0.05 }));
	const src = canvas.dataset.hull;
	if (src) {
		fetch(src)
			.then((r) => (r.ok ? r.json() : null))
			.then((data) => {
				if (!data?.stations?.length) return;
				const real = buildFromHull(data);
				model = real.lines.filter((l) => HULL.includes(l.kind));
				vessel = real;
				age = 0;
				draw();
			})
			.catch(() => {});
	}

	let w = 0;
	let h = 0;
	let raf = 0;
	let last = 0;
	let t = Math.random() * 30;
	let visible = true;
	let allowed = motion.allowed;

	const resize = () => {
		const r = canvas.getBoundingClientRect();
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		w = Math.max(1, Math.round(r.width));
		h = Math.max(1, Math.round(r.height));
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	};

	const draw = () => {
		ctx.clearRect(0, 0, w, h);
		const wide = w >= 1000;
		// Side elevation, the hull's length across the whole screen.
		const S = wide ? w * 1.02 : w * 1.12;
		const cx = w / 2;
		const base = wide ? h * 0.9 : h * 0.97;

		// Swell: heave and pitch; a hint of yaw and tilt so the sections show depth.
		const heave = Math.sin(t * 0.9) * 0.004;
		const pitch = Math.sin(t * 0.6 + 1) * 0.008;
		const yaw = 0.05 + Math.sin(t * 0.15) * 0.03;
		const tilt = 0.1;
		const [cyw, syw] = [Math.cos(yaw), Math.sin(yaw)];
		const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
		const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
		const project = ([x, y, z]) => {
			// pitch about the midship, then a slight yaw and tilt
			const x1 = x * cp + z * sp;
			const z1 = -x * sp + z * cp + heave;
			const x2 = x1 * cyw - y * syw;
			const y2 = x1 * syw + y * cyw;
			const y3 = y2 * ct - z1 * st;
			const z3 = y2 * st + z1 * ct;
			const p = 8 / (8 + y3);
			return [cx + x2 * S * p, base - z3 * S * p, y3];
		};

		const clamp01 = (v) => Math.max(0, Math.min(1, v));
		const build = allowed ? clamp01(age / 3.4) : 1; // 0 → 1 over the opening
		const path = (pts, frac = 1) => {
			const n = Math.max(2, Math.ceil(pts.length * frac));
			ctx.beginPath();
			for (let i = 0; i < n && i < pts.length; i++) (i ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1]));
		};
		const order = (L) =>
			L.kind === 'station' ? 0.02 + (L.u ?? 0) * 0.42 : L.kind === 'wl' ? 0.5 : L.kind === 'sheer' ? 0.56 : L.kind === 'rail' ? 0.66 : L.kind === 'house' || L.kind === 'window' ? 0.74 : 0.84;
		const wlz = vessel.wl;

		// Water: a few rippling lines along the waterline, across the screen.
		const wlY = project([0, 0, wlz])[1];
		for (let k = 0; k < 6; k++) {
			const yy = wlY + k * k * 5;
			ctx.strokeStyle = `rgba(10, 114, 200, ${((0.16 - k * 0.022) * build).toFixed(3)})`;
			ctx.lineWidth = 1;
			ctx.beginPath();
			for (let x = 0; x <= w; x += 12) {
				const y = yy + Math.sin(x * 0.012 + t * (1.2 - k * 0.12) + k) * (2 + k);
				if (x) ctx.lineTo(x, y);
				else ctx.moveTo(x, y);
			}
			ctx.stroke();
		}

		// Reflection: the hull lines mirrored in the water plane, very faint.
		ctx.lineWidth = 1;
		for (const L of model) {
			if (L.kind !== 'sheer' && L.kind !== 'station') continue;
			const pts = L.pts.map(([x, y, z]) => project([x, y, 2 * wlz - z]));
			ctx.strokeStyle = `rgba(10, 114, 200, ${(0.05 * build).toFixed(3)})`;
			path(pts);
			ctx.stroke();
		}

		const sweep = ((t * 0.07) % 1.5) - 0.25;

		// The scan: a vertical bar of light crossing the hull, stern to bow.
		if (build >= 1 && sweep > -0.05 && sweep < 1.05) {
			const [bx, by0] = project([sweep - 0.5, 0, -0.03]);
			const by1 = project([sweep - 0.5, 0, 0.32])[1];
			const grad = ctx.createLinearGradient(bx - 40, 0, bx + 40, 0);
			grad.addColorStop(0, 'rgba(20, 200, 200, 0)');
			grad.addColorStop(0.5, 'rgba(20, 200, 200, 0.12)');
			grad.addColorStop(1, 'rgba(20, 200, 200, 0)');
			ctx.fillStyle = grad;
			ctx.fillRect(bx - 40, by1, 80, by0 - by1);
			ctx.strokeStyle = 'rgba(20, 200, 200, 0.5)';
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(bx, by1);
			ctx.lineTo(bx, by0);
			ctx.stroke();
		}

		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		const wls = [];
		for (const L of model) {
			const o = order(L);
			const frac = clamp01((build - o) / 0.14);
			if (frac <= 0) continue;
			const pts = L.pts.map(project);
			if (L.kind === 'wl') wls.push(pts);
			const depth = pts.reduce((a, p) => a + p[2], 0) / pts.length; // − near … + far
			const near = Math.max(0.25, Math.min(1, 0.65 - depth * 2.2));
			let col = '10, 114, 200';
			let a = 0.22;
			let lw = 1;
			if (L.kind === 'sheer') { col = '11, 27, 76'; a = 0.55; lw = 1.8; }
			else if (L.kind === 'station') { a = 0.2; }
			else if (L.kind === 'wl') {
				// Low waterlines navy, high ones toward aqua.
				const zf = Math.min(1, L.pts[0][2] / 0.2);
				col = `${Math.round(11 + 9 * zf)}, ${Math.round(60 + 140 * zf)}, ${Math.round(140 + 60 * zf)}`;
				a = 0.22;
			}
			else if (L.kind === 'rail') { col = '11, 27, 76'; a = 0.3; lw = 1.1; }
			else if (L.kind === 'house') { col = '11, 27, 76'; a = 0.5; lw = 1.4; }
			else if (L.kind === 'window') { col = '10, 114, 200'; a = 0.5; lw = 1.2; }
			else if (L.kind === 'mast') { col = '11, 27, 76'; a = 0.5; lw = 1.5; }
			else if (L.kind === 'stay') { col = '11, 27, 76'; a = 0.2; lw = 0.8; }
			let glow = 0;
			if (L.kind === 'station' && L.u !== null && build >= 1) {
				const k = Math.max(0, 1 - Math.abs(L.u - sweep) / 0.07);
				if (k > 0) { col = '20, 200, 200'; a = 0.25 + 0.7 * k; lw = 1 + 1.2 * k; glow = 10 * k; }
			}
			// A line being drawn for the first time leads with a bright tip.
			if (frac < 1) { col = '20, 200, 200'; a = 0.7; }
			ctx.shadowBlur = glow;
			ctx.shadowColor = 'rgba(20, 200, 200, 0.9)';
			ctx.strokeStyle = `rgba(${col}, ${(a * near).toFixed(3)})`;
			ctx.lineWidth = lw;
			path(pts, frac);
			ctx.stroke();
		}
		ctx.shadowBlur = 0;

		// Water running past: points of light along the waterlines, bow → stern.
		if (build >= 1 && wls.length) {
			for (const p of particles) {
				const line = wls[p.line % wls.length];
				const n = line.length - 1;
				const i = Math.floor((1 - p.s) * n);
				const tail = Math.min(n, i + 10);
				const g2 = ctx.createLinearGradient(line[i][0], line[i][1], line[tail][0], line[tail][1]);
				g2.addColorStop(0, 'rgba(20, 200, 200, 0.6)');
				g2.addColorStop(1, 'rgba(20, 200, 200, 0)');
				ctx.strokeStyle = g2;
				ctx.lineWidth = 1.4;
				path(line.slice(i, tail + 1));
				ctx.stroke();
				ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
				ctx.beginPath();
				ctx.arc(line[i][0], line[i][1], 1.6, 0, Math.PI * 2);
				ctx.fill();
			}
		}

		// Station numbers under the baseline.
		if (build >= 1) {
			ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'top';
			ctx.fillStyle = 'rgba(83, 97, 115, 0.55)';
			for (let k = 0; k <= 20; k += 2) {
				const [x, y] = project([k / 20 - 0.5, 0, -0.012]);
				if (x > 8 && x < w - 8) ctx.fillText(String(k), x, Math.min(h - 14, y));
			}
		}

		// Dimensions, one at a time, as a CAD annotation would show them.
		const dm = vessel.dims;
		if (dm && build >= 1) {
			const cyc = (t / 4.5) % 2;
			const which = Math.floor(cyc);
			const fade = Math.sin(Math.PI * (cyc - which)) ** 0.6;
			let a0;
			let a1;
			let label;
			let off;
			if (which === 0) {
				a0 = [-0.45, 0, dm.deck + 0.06];
				a1 = [0.45, 0, dm.deck + 0.06];
				off = [0, 0, -0.02];
				label = `LOA ${dm.L.toFixed(2)} m`;
			} else {
				a0 = [0.3, 0, 0];
				a1 = [0.3, 0, dm.bowDeck];
				off = [-0.02, 0, 0];
				label = `D ${(dm.bowDeck * dm.L).toFixed(2)} m`;
			}
			const p0 = project(a0);
			const p1 = project(a1);
			const e0 = project(a0.map((v, i) => v + off[i]));
			const e1 = project(a1.map((v, i) => v + off[i]));
			ctx.globalAlpha = fade;
			ctx.strokeStyle = 'rgba(11, 27, 76, 0.55)';
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(p0[0], p0[1]);
			ctx.lineTo(p1[0], p1[1]);
			ctx.moveTo(p0[0], p0[1]);
			ctx.lineTo(e0[0], e0[1]);
			ctx.moveTo(p1[0], p1[1]);
			ctx.lineTo(e1[0], e1[1]);
			ctx.stroke();
			for (const q of [p0, p1]) {
				ctx.fillStyle = 'rgba(11, 27, 76, 0.7)';
				ctx.beginPath();
				ctx.arc(q[0], q[1], 2.2, 0, Math.PI * 2);
				ctx.fill();
			}
			const mx = (p0[0] + p1[0]) / 2;
			const my = (p0[1] + p1[1]) / 2;
			ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
			const tw = ctx.measureText(label).width + 16;
			ctx.fillStyle = 'rgba(11, 27, 76, 0.9)';
			ctx.beginPath();
			ctx.roundRect(mx - tw / 2, my - 11, tw, 22, 11);
			ctx.fill();
			ctx.fillStyle = '#fff';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(label, mx, my + 0.5);
			ctx.globalAlpha = 1;
		}
	};

	const tick = (now) => {
		raf = 0;
		if (!allowed || !visible || document.hidden) return;
		if (now - last >= FRAME_MS) {
			const dt = Math.min(0.1, (now - last) / 1000 || 0);
			t += dt;
			age += dt;
			for (const p of particles) {
				p.s += p.v * dt;
				if (p.s > 1) {
					p.s = 0;
					p.line = Math.floor(Math.random() * 16);
					p.v = 0.05 + Math.random() * 0.05;
				}
			}
			last = now;
			draw();
		}
		raf = requestAnimationFrame(tick);
	};
	const start = () => {
		if (raf || !allowed || !visible || document.hidden) return;
		last = performance.now();
		raf = requestAnimationFrame(tick);
	};
	const stop = () => {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
	};

	resize();
	draw();
	const ro = new ResizeObserver(() => {
		resize();
		draw();
	});
	ro.observe(canvas);
	const io = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) start();
		else stop();
	});
	io.observe(canvas);
	const onVisibility = () => (document.hidden ? stop() : start());
	document.addEventListener('visibilitychange', onVisibility);
	const offMotion = motion.subscribe((ok) => {
		allowed = ok;
		if (ok) start();
		else {
			stop();
			draw();
		}
	});

	return () => {
		stop();
		ro.disconnect();
		io.disconnect();
		document.removeEventListener('visibilitychange', onVisibility);
		offMotion();
	};
}
