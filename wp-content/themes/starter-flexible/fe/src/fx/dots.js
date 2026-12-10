// Software Engineering closing panel: a field of dots with a few soft
// swells drifting across it on their own (slow Lissajous paths), dots
// growing and taking the Lasan colours as one passes; the pointer adds one
// more swell of its own.
//
// The quiet grid is drawn once into an offscreen canvas; a frame copies it
// and redraws only the dots a swell reaches. It runs only while the panel is
// on screen and motion is allowed (otherwise the still grid stays).
import { motion } from '../lib/stores/motion.svelte.js';
import { LITE } from './_device.js';

const STEP = LITE ? 24 : 20;
const R = 210; // reach of a swell, px
const WANDER = LITE ? 2 : 3;
const COLS = [[11, 27, 76], [18, 58, 134], [10, 114, 200], [77, 163, 232], [20, 200, 200]];

export default function seDots(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const host = canvas.closest('.se-cta__panel') || canvas.parentElement;
	const base = document.createElement('canvas');
	const bctx = base.getContext('2d');
	let w = 0;
	let h = 0;
	let dpr = 1;
	let raf = 0;
	let last = 0;
	const ptr = { x: -999, y: -999, on: 0, target: 0 };

	const resize = () => {
		const r = canvas.getBoundingClientRect();
		dpr = Math.min(window.devicePixelRatio || 1, LITE ? 1.25 : 2, 1.5);
		w = r.width;
		h = r.height;
		for (const c of [canvas, base]) {
			c.width = Math.round(w * dpr);
			c.height = Math.round(h * dpr);
		}
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		bctx.clearRect(0, 0, w, h);
		bctx.fillStyle = 'rgba(11, 27, 76, 0.22)';
		bctx.beginPath();
		for (let y = STEP / 2; y < h; y += STEP) {
			for (let x = STEP / 2; x < w; x += STEP) {
				bctx.moveTo(x + 1.3, y);
				bctx.arc(x, y, 1.3, 0, Math.PI * 2);
			}
		}
		bctx.fill();
	};

	// Drifting swells: centre = (0.5 + ax·sin(t·fx + px), 0.5 + ay·sin(t·fy + py)) of the panel.
	const swells = Array.from({ length: WANDER }, (_, i) => ({
		ax: 0.42 - i * 0.04,
		ay: 0.38 - i * 0.05,
		fx: 0.11 + i * 0.037,
		fy: 0.17 + i * 0.029,
		px: i * 2.1,
		py: 1.3 + i * 1.7,
		r: R * (1 - i * 0.12),
	}));
	let t = 0;
	let visible = false;

	const centres = () => {
		const cs = swells.map((s) => ({
			x: w * (0.5 + s.ax * Math.sin(t * s.fx + s.px)),
			y: h * (0.5 + s.ay * Math.sin(t * s.fy + s.py)),
			r: s.r,
			k: 1,
		}));
		if (ptr.on > 0.02) cs.push({ x: ptr.x, y: ptr.y, r: R, k: ptr.on });
		return cs;
	};

	const draw = () => {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.drawImage(base, 0, 0);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (!motion.allowed) return;
		const cs = centres();
		// Only the rows and columns some swell reaches.
		let x0 = w;
		let x1 = 0;
		let y0 = h;
		let y1 = 0;
		for (const c of cs) {
			x0 = Math.min(x0, c.x - c.r);
			x1 = Math.max(x1, c.x + c.r);
			y0 = Math.min(y0, c.y - c.r);
			y1 = Math.max(y1, c.y + c.r);
		}
		const gx0 = Math.max(STEP / 2, Math.floor((x0 - STEP / 2) / STEP) * STEP + STEP / 2);
		const gy0 = Math.max(STEP / 2, Math.floor((y0 - STEP / 2) / STEP) * STEP + STEP / 2);
		for (let y = gy0; y < Math.min(h, y1); y += STEP) {
			for (let x = gx0; x < Math.min(w, x1); x += STEP) {
				let near = 0;
				for (const c of cs) {
					const dx = x - c.x;
					const dy = y - c.y;
					const d2 = dx * dx + dy * dy;
					if (d2 >= c.r * c.r) continue;
					const f = c.k * (1 - Math.sqrt(d2) / c.r) ** 2;
					near = near + f - near * f; // overlapping swells add up softly
				}
				if (near < 0.03) continue;
				const c = COLS[Math.floor(((x / w) * 0.7 + (y / h) * 0.3) * (COLS.length - 0.001))];
				ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(0.35 + near * 0.65).toFixed(3)})`;
				ctx.beginPath();
				ctx.arc(x, y, 1.4 + near * 3.6, 0, Math.PI * 2);
				ctx.fill();
			}
		}
	};

	const tick = (now) => {
		raf = 0;
		const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
		// Phones: about 30 frames a second is plenty for a slow drift.
		if (LITE && now - last < 30) {
			raf = requestAnimationFrame(tick);
			return;
		}
		last = now;
		t += dt;
		ptr.on += (ptr.target - ptr.on) * Math.min(1, dt * 6);
		draw();
		if (visible && motion.allowed) raf = requestAnimationFrame(tick);
	};
	const kick = () => {
		if (raf || !visible || !motion.allowed) return;
		last = performance.now();
		raf = requestAnimationFrame(tick);
	};
	const onMove = (e) => {
		const r = canvas.getBoundingClientRect();
		ptr.x = e.clientX - r.left;
		ptr.y = e.clientY - r.top;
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
		if (visible) kick();
	});
	io.observe(canvas);
	const offMotion = motion.subscribe(() => {
		if (motion.allowed) kick();
		else draw();
	});
	return () => {
		if (raf) cancelAnimationFrame(raf);
		ro.disconnect();
		io.disconnect();
		offMotion();
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
	};
}
