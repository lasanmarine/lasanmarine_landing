// Software Engineering closing panel: a field of dots. A slow ripple runs
// through it; near the pointer the dots swell and take colour.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-dots]';

const STEP = 20;
const COLS = [[255, 107, 91], [255, 182, 72], [18, 198, 201], [47, 107, 242], [107, 92, 246]];

export default function seDots(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const host = canvas.parentElement;
	let w = 0;
	let h = 0;
	let raf = 0;
	let t = 0;
	let last = 0;
	let visible = true;
	const ptr = { x: -999, y: -999, on: 0, target: 0 };

	const resize = () => {
		const r = canvas.getBoundingClientRect();
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		w = r.width;
		h = r.height;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	};
	const draw = () => {
		ctx.clearRect(0, 0, w, h);
		for (let y = STEP / 2; y < h; y += STEP) {
			for (let x = STEP / 2; x < w; x += STEP) {
				const wave = 0.5 + 0.5 * Math.sin(x * 0.012 + y * 0.018 - t * 1.4);
				const d = Math.hypot(x - ptr.x, y - ptr.y);
				const near = ptr.on * Math.max(0, 1 - d / 190) ** 2;
				const r = 0.9 + wave * 0.5 + near * 3.2;
				if (near > 0.02) {
					const c = COLS[Math.floor(((x / w) * 0.7 + (y / h) * 0.3) * (COLS.length - 0.001))];
					ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(0.35 + near * 0.65).toFixed(3)})`;
				} else {
					ctx.fillStyle = `rgba(18, 19, 23, ${(0.1 + wave * 0.1).toFixed(3)})`;
				}
				ctx.beginPath();
				ctx.arc(x, y, r, 0, Math.PI * 2);
				ctx.fill();
			}
		}
	};
	const tick = (now) => {
		raf = 0;
		if (!visible || document.hidden || !motion.allowed) return;
		const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
		last = now;
		t += dt;
		ptr.on += (ptr.target - ptr.on) * Math.min(1, dt * 5);
		draw();
		raf = requestAnimationFrame(tick);
	};
	const start = () => {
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
	const onLeave = () => (ptr.target = 0);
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
	});
	io.observe(canvas);
	const off = motion.subscribe((ok) => (ok ? start() : draw()));
	return () => {
		if (raf) cancelAnimationFrame(raf);
		ro.disconnect();
		io.disconnect();
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
		off();
	};
}
