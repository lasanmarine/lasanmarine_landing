// Software Engineering visuals: a hull on a canvas.
//
// mode "scan": a noisy point cloud of a hull (as a laser scan delivers it)
//   turns slowly; the noise settles, station sections are fitted, then the
//   waterlines and sheer; the cloud fades behind the finished lines; repeat.
//   The stage labels beside it ([data-se-stage]) follow along.
// mode "wire": the finished lines only, turning — a 3D viewer.
// mode "reel": the scan as a show piece on black: a dense cloud coloured
//   along the hull (warm aft → aqua → blue → violet forward), added light so
//   it glows where it is dense, lines with a soft bloom; the pointer turns
//   and tips it.
//
// ~30 fps, only on screen and in a visible tab. With motion off it draws the
// finished model once and stops.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-scan]';

const L = 2.4; // hull proportions in model units
const B = 0.62;
const D = 0.36;
const CYCLE = 14; // seconds per scan → CAD loop
const FRAME_MS = 1000 / 30;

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

function buildCloud(n) {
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

function buildCurves() {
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

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => v * v * (3 - 2 * v);

export default function seScan(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const mode = ['wire', 'reel'].includes(canvas.dataset.mode) ? canvas.dataset.mode : 'scan';
	const reel = mode === 'reel';
	const look = { yaw: 0, tilt: 0, ty: 0, tt: 0 };
	const zone = canvas.closest('section') || canvas.parentElement;
	const host = canvas.closest('.se-win__body, .se-reel__panel');
	const stages = host ? [...host.querySelectorAll('[data-se-stage]')] : [];

	let cloud = mode === 'wire' ? [] : buildCloud(reel ? 3200 : 2400);
	// Reel colours: by position along the hull, a little by height.
	const REEL = [[10, 114, 200], [40, 140, 225], [77, 163, 232], [20, 200, 200], [150, 235, 235]];
	const reelColour = (x, z) => {
		const f = Math.max(0, Math.min(0.999, (x / L + 0.5) * 0.9 + (z / D) * 0.12 + 0.03)) * (REEL.length - 1);
		const a = REEL[Math.floor(f)];
		const b = REEL[Math.floor(f) + 1];
		const k = f - Math.floor(f);
		return a.map((c, j) => Math.round(c + (b[j] - c) * k));
	};
	for (const p of cloud) p.c = reel ? reelColour(p.x, p.z) : null;
	// Reel: points grouped by colour (16 steps along the hull), so each group
	// is one fill.
	let buckets = [];
	let bucketColour = [];
	const bucketise = () => {
		buckets = Array.from({ length: 16 }, () => []);
		bucketColour = Array.from({ length: 16 }, (_, i) => {
			const c = reelColour(((i + 0.5) / 16 - 0.5) * L, D * 0.5);
			return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
		});
		for (const p of cloud) {
			const k = Math.max(0, Math.min(15, Math.floor((p.x / L + 0.5) * 16)));
			buckets[k].push(p);
		}
	};
	if (reel) bucketise();

	// The reel shows a real hull when one is given (data-hull: KH2's sections,
	// waterlines, edges and surface points), scaled to this canvas's units.
	if (reel && canvas.dataset.hull) {
		const K = L;
		const map = ([x, y, z]) => [x * K, y * K, z * K - 0.3];
		fetch(canvas.dataset.hull)
			.then((r) => (r.ok ? r.json() : null))
			.then((data) => {
				if (!data?.cloud?.length) return;
				const pts = [];
				data.cloud.forEach((q, i) => {
					const [x, y, z] = map([q[0], q[1] * (i % 2 ? -1 : 1), q[2]]);
					pts.push({ x, y, z, n: [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5] });
				});
				cloud = pts;
				bucketise();
				const mirror = (a) => a.map(([x, y, z]) => [x, -y, z]);
				const cs = [];
				for (const st of data.stations) cs.push({ kind: 'station', pts: [...mirror(st.pts).reverse(), ...st.pts].map(map) });
				for (const wl of data.waterlines) {
					cs.push({ kind: 'wl', pts: wl.pts.map(map) });
					cs.push({ kind: 'wl', pts: mirror(wl.pts).map(map) });
				}
				for (const e of data.edges) {
					cs.push({ kind: 'sheer', pts: e.map(map) });
					cs.push({ kind: 'sheer', pts: mirror(e).map(map) });
				}
				curves = cs;
			})
			.catch(() => {});
	}
	let curves = buildCurves();

	let w = 0;
	let h = 0;
	let raf = 0;
	let last = 0;
	let t = 0;
	let visible = true;
	let allowed = motion.allowed;
	let stageShown = -1;

	const resize = () => {
		const r = canvas.getBoundingClientRect();
		// Cap the backing store: a full-screen reel on a wide monitor would
		// otherwise be several million pixels to composite every frame.
		const budget = reel ? 1.0e6 : 0.9e6;
		const dpr = Math.min(window.devicePixelRatio || 1, reel ? 1.25 : 1.5, Math.sqrt(budget / Math.max(1, r.width * r.height)));
		w = Math.max(1, r.width);
		h = Math.max(1, r.height);
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	};

	const project = (x, y, z, rot) => {
		const cr = Math.cos(rot);
		const sr = Math.sin(rot);
		const tilt = (reel ? 0.62 : 0.36) + look.tilt;
		const ct = Math.cos(tilt);
		const st = Math.sin(tilt);
		// turn about the vertical, then tip toward the viewer
		const x1 = x * cr - y * sr;
		const y1 = x * sr + y * cr;
		const y2 = y1 * ct - z * st;
		const z2 = y1 * st + z * ct;
		const persp = 6 / (6 + y2);
		const s = reel ? Math.min(w / 2.9, h / 1.05) : Math.min(w / 2.75, h / 1.25);
		return [w / 2 + x1 * s * persp, h * (reel ? 0.5 : 0.46) - z2 * s * persp, persp];
	};

	const drawCurve = (c, rot, frac, style) => {
		const n = Math.max(2, Math.floor(c.pts.length * frac));
		ctx.strokeStyle = style;
		ctx.beginPath();
		for (let i = 0; i < n; i++) {
			const [px, py] = project(c.pts[i][0], c.pts[i][1], c.pts[i][2], rot);
			if (i === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.stroke();
	};

	const setStage = (s) => {
		if (s === stageShown) return;
		stageShown = s;
		stages.forEach((el, i) => el.classList.toggle('is-on', i === s));
	};

	const draw = (finished = false) => {
		ctx.clearRect(0, 0, w, h);
		// a slow sway around a three-quarter view, bow to the right, never end-on
		look.yaw += (look.ty - look.yaw) * 0.06;
		look.tilt += (look.tt - look.tilt) * 0.06;
		const rot = (mode === 'wire' ? -0.5 + t * 0.22 : reel ? -0.62 + Math.sin(t * 0.18) * 0.38 : -0.42 + Math.sin(t * 0.22) * 0.32) + look.yaw;
		const phase = finished ? 1 : mode === 'wire' ? 1 : (t % CYCLE) / CYCLE;

		// scan → settle (0–.3), sections (.3–.55), lines (.55–.8), hold (.8–1)
		const noise = finished ? 0 : 1 - ease(clamp01(phase / 0.3));
		const secFrac = ease(clamp01((phase - 0.3) / 0.25));
		const lineFrac = ease(clamp01((phase - 0.55) / 0.25));
		const cloudAlpha = mode === 'wire' ? 0 : 0.85 - 0.6 * lineFrac;
		const fadeOut = finished || mode === 'wire' ? 1 : 1 - ease(clamp01((phase - 0.94) / 0.06));

		if (mode !== 'wire' && !finished) setStage(phase < 0.3 ? 0 : phase < 0.62 ? 1 : 2);
		if (finished) setStage(2);

		if (reel) {
			// Glowing cloud: additive dots, bigger and brighter near the viewer.
			// Points are pre-sorted into colour buckets; each bucket is filled in
			// two passes (far, near) as one path — a few dozen fills a frame.
			ctx.globalCompositeOperation = 'lighter';
			const ca = 1 - 0.55 * lineFrac;
			const j = noise * 0.06;
			for (let b = 0; b < buckets.length; b++) {
				const list = buckets[b];
				if (!list.length) continue;
				const qs = list.map((p) => project(p.x + p.n[0] * j, p.y + p.n[1] * j, p.z + p.n[2] * j, rot));
				for (let pass = 0; pass < 2; pass++) {
					ctx.beginPath();
					const r = pass ? 2.6 : 1.4;
					for (const q of qs) {
						if ((q[2] > 0.97) !== Boolean(pass)) continue;
						ctx.rect(q[0] - r / 2, q[1] - r / 2, r, r);
					}
					ctx.fillStyle = bucketColour[b];
					ctx.globalAlpha = ca * (pass ? 0.95 : 0.5);
					ctx.fill();
				}
			}
			ctx.globalAlpha = 1;
			// Lines with a cheap glow: a wide faint stroke under a thin bright one.
			for (const c of curves) {
				const frac = c.kind === 'station' ? secFrac : lineFrac;
				if (frac <= 0) continue;
				const rgb = c.kind === 'station' ? '120, 240, 235' : '200, 220, 255';
				if (c.kind === 'sheer') {
					ctx.lineWidth = 3.5;
					drawCurve(c, rot, frac, `rgba(${rgb}, ${(0.12 * fadeOut).toFixed(3)})`);
				}
				ctx.lineWidth = 1.2;
				drawCurve(c, rot, frac, `rgba(${rgb}, ${(0.85 * fadeOut).toFixed(3)})`);
			}
			ctx.globalCompositeOperation = 'source-over';
			return;
		}

		if (cloudAlpha > 0.01) {
			for (const p of cloud) {
				const j = noise * 0.045;
				const [px, py, s] = project(p.x + p.n[0] * j, p.y + p.n[1] * j, p.z + p.n[2] * j, rot);
				ctx.fillStyle = `rgba(110, 200, 255, ${(cloudAlpha * (0.35 + 0.65 * Math.min(1, (s - 0.85) * 4))).toFixed(3)})`;
				ctx.fillRect(px, py, 1.4, 1.4);
			}
		}

		ctx.lineWidth = 1.1;
		const a = fadeOut;
		for (const c of curves) {
			if (c.kind === 'station') {
				if (secFrac > 0) drawCurve(c, rot, secFrac, `rgba(20, 200, 200, ${(0.75 * a).toFixed(3)})`);
			} else if (lineFrac > 0) {
				const col = c.kind === 'sheer' || c.kind === 'keel' ? `rgba(255, 255, 255, ${(0.9 * a).toFixed(3)})` : `rgba(77, 184, 240, ${(0.7 * a).toFixed(3)})`;
				drawCurve(c, rot, lineFrac, col);
			}
		}
	};

	const tick = (now) => {
		raf = 0;
		if (!allowed || !visible || document.hidden) return;
		if (now - last >= (reel ? 1000 / 24 : FRAME_MS)) {
			t += Math.min(0.1, (now - last) / 1000);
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

	const onMove = (e) => {
		if (!reel) return;
		const r = canvas.getBoundingClientRect();
		look.ty = ((e.clientX - r.left) / r.width - 0.5) * 1.1;
		look.tt = ((e.clientY - r.top) / r.height - 0.5) * 0.5;
	};
	const onLeave = () => {
		look.ty = 0;
		look.tt = 0;
	};
	zone.addEventListener('pointermove', onMove);
	zone.addEventListener('pointerleave', onLeave);

	resize();
	t = mode === 'scan' ? CYCLE * 0.62 : reel ? CYCLE * 0.1 : 0; // the scan opens on its lines; the reel on the raw cloud
	draw(!allowed);

	const ro = new ResizeObserver(() => {
		resize();
		draw(!allowed);
	});
	ro.observe(canvas);
	const io = new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
		if (visible) start();
		else stop();
	});
	io.observe(canvas);
	const onVis = () => (document.hidden ? stop() : start());
	document.addEventListener('visibilitychange', onVis);
	const offMotion = motion.subscribe((ok) => {
		allowed = ok;
		if (ok) start();
		else {
			stop();
			draw(true);
		}
	});

	return () => {
		stop();
		ro.disconnect();
		io.disconnect();
		document.removeEventListener('visibilitychange', onVis);
		zone.removeEventListener('pointermove', onMove);
		zone.removeEventListener('pointerleave', onLeave);
		offMotion();
	};
}
