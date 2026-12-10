// Software Engineering hero backdrop: geometry in motion.
//
// - Wireframe solids (icosahedron, octahedron, cube, tetrahedron) turning in
//   3D, their near edges brighter than their far ones, a dot at each vertex;
//   they lean away from the pointer (parallax) and drift with the scroll.
// - A plexus: points drifting in the plane, joined when close; near the
//   pointer they are drawn to it and tie themselves to it.
//
// ~40 fps, only on screen in a visible tab; with motion off, one still frame.
import { motion } from '../lib/stores/motion.svelte.js';
import { LITE } from './_device.js';



const FRAME_MS = 1000 / 40;
const PHI = (1 + Math.sqrt(5)) / 2;

/** Vertices, and edges as the pairs at the shortest distance. */
function solid(verts) {
	let min = Infinity;
	for (let i = 0; i < verts.length; i++)
		for (let j = i + 1; j < verts.length; j++) min = Math.min(min, dist(verts[i], verts[j]));
	const edges = [];
	for (let i = 0; i < verts.length; i++)
		for (let j = i + 1; j < verts.length; j++) if (Math.abs(dist(verts[i], verts[j]) - min) < 1e-6) edges.push([i, j]);
	const r = Math.max(...verts.map((v) => Math.hypot(...v)));
	return { verts: verts.map((v) => v.map((c) => c / r)), edges };
}
function dist(a, b) {
	return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
const SOLIDS = {
	ico: solid(
		[[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]],
	),
	oct: solid([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]),
	cube: solid([[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]]),
	tet: solid([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]),
};

// Where each solid sits (fractions of the canvas), its size (fraction of the
// shorter side), spin rates, how much it answers the pointer (depth).
const LAYOUT = [
	{ kind: 'ico', x: 0.9, y: 0.16, s: 0.3, a: 0.11, b: 0.07, d: 1 },
	{ kind: 'oct', x: 0.05, y: 0.82, s: 0.2, a: -0.09, b: 0.13, d: 0.7 },
	{ kind: 'cube', x: 0.5, y: 0.06, s: 0.1, a: 0.16, b: -0.1, d: 0.45 },
	{ kind: 'tet', x: 0.62, y: 0.92, s: 0.14, a: -0.13, b: -0.08, d: 0.6 },
	{ kind: 'ico', x: 0.42, y: 0.74, s: 0.07, a: 0.2, b: 0.15, d: 0.35 },
];

export default function seField(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const host = canvas.closest('section') || canvas.parentElement;

	let w = 0;
	let h = 0;
	let raf = 0;
	let last = 0;
	let t = Math.random() * 20;
	let visible = true;
	let allowed = motion.allowed;
	const ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: 0, target: 0 };
	let dots = [];

	const seed = () => {
		const n = Math.round(Math.min(90, (w * h) / 16000));
		dots = Array.from({ length: n }, () => ({
			x: Math.random() * w,
			y: Math.random() * h,
			vx: (Math.random() - 0.5) * 14,
			vy: (Math.random() - 0.5) * 14,
		}));
	};

	const resize = () => {
		const r = canvas.getBoundingClientRect();
		const dpr = Math.min(window.devicePixelRatio || 1, LITE ? 1.25 : 2, 1.75);
		const nw = Math.max(1, r.width);
		const nh = Math.max(1, r.height);
		const reseed = Math.abs(nw - w) > 80 || !dots.length;
		w = nw;
		h = nh;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (reseed) seed();
	};

	const drawSolid = (L) => {
		const sh = SOLIDS[L.kind];
		const size = Math.min(w, h) * L.s;
		const px = ptr.on * (ptr.x - w / 2) / w;
		const py = ptr.on * (ptr.y - h / 2) / h;
		const cx = L.x * w - px * 60 * L.d;
		const cy = L.y * h - py * 60 * L.d;
		const ax = t * L.a + py * 0.8 * L.d;
		const ay = t * L.b + px * 0.8 * L.d;
		const ca = Math.cos(ax);
		const sa = Math.sin(ax);
		const cb = Math.cos(ay);
		const sb = Math.sin(ay);
		const pts = sh.verts.map(([x, y, z]) => {
			const y1 = y * ca - z * sa;
			const z1 = y * sa + z * ca;
			const x2 = x * cb + z1 * sb;
			const z2 = -x * sb + z1 * cb;
			const p = 3 / (3 + z2);
			return [cx + x2 * size * p, cy + y1 * size * p, z2];
		});
		for (const [i, j] of sh.edges) {
			const z = (pts[i][2] + pts[j][2]) / 2; // -1 near … +1 far
			const a = 0.16 + 0.42 * (1 - (z + 1) / 2);
			ctx.strokeStyle = `rgba(${Math.round(18 + 30 * (z + 1))}, ${Math.round(150 - 30 * (z + 1))}, ${Math.round(220 + 10 * z)}, ${a.toFixed(3)})`;
			ctx.lineWidth = 1 + (1 - (z + 1) / 2) * 0.8;
			ctx.beginPath();
			ctx.moveTo(pts[i][0], pts[i][1]);
			ctx.lineTo(pts[j][0], pts[j][1]);
			ctx.stroke();
		}
		for (const [x, y, z] of pts) {
			const r = 1.6 + (1 - (z + 1) / 2) * 1.8;
			ctx.fillStyle = `rgba(18, 198, 201, ${(0.45 + 0.4 * (1 - (z + 1) / 2)).toFixed(3)})`;
			ctx.beginPath();
			ctx.arc(x, y, r, 0, Math.PI * 2);
			ctx.fill();
		}
	};

	const drawPlexus = (dt) => {
		const R = 130;
		for (const d of dots) {
			if (ptr.on > 0.05) {
				const dx = ptr.x - d.x;
				const dy = ptr.y - d.y;
				const dd = Math.hypot(dx, dy);
				if (dd < 220 && dd > 1) {
					d.vx += (dx / dd) * 40 * dt * ptr.on;
					d.vy += (dy / dd) * 40 * dt * ptr.on;
				}
			}
			d.vx *= 0.985;
			d.vy *= 0.985;
			const sp = Math.hypot(d.vx, d.vy);
			if (sp < 6) {
				d.vx += (Math.random() - 0.5) * 2;
				d.vy += (Math.random() - 0.5) * 2;
			}
			d.x += d.vx * dt;
			d.y += d.vy * dt;
			if (d.x < 0 || d.x > w) d.vx *= -1;
			if (d.y < 0 || d.y > h) d.vy *= -1;
			d.x = Math.max(0, Math.min(w, d.x));
			d.y = Math.max(0, Math.min(h, d.y));
		}
		ctx.lineWidth = 1;
		for (let i = 0; i < dots.length; i++) {
			const a = dots[i];
			for (let j = i + 1; j < dots.length; j++) {
				const b = dots[j];
				const dx = a.x - b.x;
				const dy = a.y - b.y;
				if (Math.abs(dx) > R || Math.abs(dy) > R) continue;
				const dd = Math.hypot(dx, dy);
				if (dd < R) {
					ctx.strokeStyle = `rgba(26, 134, 224, ${(0.18 * (1 - dd / R)).toFixed(3)})`;
					ctx.beginPath();
					ctx.moveTo(a.x, a.y);
					ctx.lineTo(b.x, b.y);
					ctx.stroke();
				}
			}
			if (ptr.on > 0.05) {
				const dd = Math.hypot(a.x - ptr.x, a.y - ptr.y);
				if (dd < 200) {
					ctx.strokeStyle = `rgba(18, 198, 201, ${(0.5 * ptr.on * (1 - dd / 200)).toFixed(3)})`;
					ctx.beginPath();
					ctx.moveTo(a.x, a.y);
					ctx.lineTo(ptr.x, ptr.y);
					ctx.stroke();
				}
			}
			ctx.fillStyle = 'rgba(47, 107, 242, 0.45)';
			ctx.fillRect(a.x - 1.2, a.y - 1.2, 2.4, 2.4);
		}
	};

	const draw = (dt = 0) => {
		ctx.clearRect(0, 0, w, h);
		drawPlexus(dt);
		for (const L of LAYOUT) drawSolid(L);
	};

	const tick = (now) => {
		raf = 0;
		if (!allowed || !visible || document.hidden) return;
		if (now - last >= FRAME_MS) {
			const dt = Math.min(0.08, (now - last) / 1000);
			last = now;
			t += dt;
			ptr.x += (ptr.tx - ptr.x) * 0.15;
			ptr.y += (ptr.ty - ptr.y) * 0.15;
			ptr.on += (ptr.target - ptr.on) * 0.08;
			draw(dt);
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
		const r = canvas.getBoundingClientRect();
		ptr.tx = e.clientX - r.left;
		ptr.ty = e.clientY - r.top;
		if (ptr.target === 0) {
			ptr.x = ptr.tx;
			ptr.y = ptr.ty;
		}
		ptr.target = 1;
	};
	const onLeave = () => {
		ptr.target = 0;
	};
	host.addEventListener('pointermove', onMove);
	host.addEventListener('pointerleave', onLeave);

	resize();
	draw();
	const ro = new ResizeObserver(() => {
		resize();
		draw();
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
			draw();
		}
	});

	return () => {
		stop();
		ro.disconnect();
		io.disconnect();
		document.removeEventListener('visibilitychange', onVis);
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
		offMotion();
	};
}
