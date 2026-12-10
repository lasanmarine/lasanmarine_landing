// Software Engineering closing panel: a field of dots that swell and take
// colour under the pointer.
//
// The quiet grid is drawn once into an offscreen canvas; a frame only copies
// it and redraws the few dots near the pointer. Without a pointer over the
// panel nothing runs at all.
import { motion } from '../lib/stores/motion.svelte.js';
import { LITE } from './_device.js';



const STEP = 20;
const R = 190; // reach of the pointer, px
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
		bctx.fillStyle = 'rgba(18, 19, 23, 0.16)';
		bctx.beginPath();
		for (let y = STEP / 2; y < h; y += STEP) {
			for (let x = STEP / 2; x < w; x += STEP) {
				bctx.moveTo(x + 1.1, y);
				bctx.arc(x, y, 1.1, 0, Math.PI * 2);
			}
		}
		bctx.fill();
	};

	const draw = () => {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.drawImage(base, 0, 0);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (ptr.on < 0.02) return;
		const x0 = Math.max(STEP / 2, Math.floor((ptr.x - R) / STEP) * STEP + STEP / 2);
		const y0 = Math.max(STEP / 2, Math.floor((ptr.y - R) / STEP) * STEP + STEP / 2);
		for (let y = y0; y < Math.min(h, ptr.y + R); y += STEP) {
			for (let x = x0; x < Math.min(w, ptr.x + R); x += STEP) {
				const d = Math.hypot(x - ptr.x, y - ptr.y);
				if (d > R) continue;
				const near = ptr.on * (1 - d / R) ** 2;
				const c = COLS[Math.floor(((x / w) * 0.7 + (y / h) * 0.3) * (COLS.length - 0.001))];
				ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(0.3 + near * 0.7).toFixed(3)})`;
				ctx.beginPath();
				ctx.arc(x, y, 1.1 + near * 3.2, 0, Math.PI * 2);
				ctx.fill();
			}
		}
	};

	const tick = (now) => {
		raf = 0;
		const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
		last = now;
		ptr.on += (ptr.target - ptr.on) * Math.min(1, dt * 6);
		draw();
		// Keep going only while the pointer is here or the glow is fading out.
		if (ptr.target > 0 || ptr.on > 0.02) raf = requestAnimationFrame(tick);
	};
	const kick = () => {
		if (raf || !motion.allowed) return;
		last = performance.now();
		raf = requestAnimationFrame(tick);
	};
	const onMove = (e) => {
		const r = canvas.getBoundingClientRect();
		ptr.x = e.clientX - r.left;
		ptr.y = e.clientY - r.top;
		ptr.target = 1;
		kick();
	};
	const onLeave = () => {
		ptr.target = 0;
		kick();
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
	return () => {
		if (raf) cancelAnimationFrame(raf);
		ro.disconnect();
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
	};
}
