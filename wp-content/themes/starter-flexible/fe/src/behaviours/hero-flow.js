// The home hero's backdrop: contour lines that drift like a slow swell (or a
// hull's waterlines), with a few points of light running along them.
//
// The lines give way around the pointer, like water parting round a finger,
// and close again when it leaves.
//
// Drawn on a canvas at no more than ~30 fps and only while the hero is on
// screen and the tab is visible. With motion off (OS setting or the footer
// toggle) it draws one still frame and stops.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-hero-flow]';

const LINES = 22;
const RUNNERS = 14;
const FRAME_MS = 1000 / 30;

/** Height of line `i` at x (0..1) and time t (seconds), as a fraction of the canvas. */
function lineY(i, x, t) {
	const base = 0.08 + (i / (LINES - 1)) * 0.9; // spread down the hero, the last ones below the fold
	const k = 1 + i * 0.045;
	const a = 0.022 + i * 0.0016;
	return (
		base +
		Math.sin(x * Math.PI * 2 * k + t * 0.22 + i * 0.55) * a +
		Math.sin(x * Math.PI * 4.6 - t * 0.13 + i * 1.3) * a * 0.45 +
		// lines lean downward to the right, toward the photograph
		x * 0.06
	);
}

export default function heroFlow(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;

	let width = 0;
	let height = 0;
	let dpr = 1;
	let raf = 0;
	let last = 0;
	let t = Math.random() * 40; // a different moment each visit
	let visible = true;
	let allowed = motion.allowed;
	// The pointer, in canvas px, eased toward where it really is; `pull` fades
	// the parting in and out.
	const ptr = { x: 0, y: 0, tx: 0, ty: 0, pull: 0, target: 0 };
	const host = canvas.closest('section') || canvas.parentElement;

	const runners = Array.from({ length: RUNNERS }, (_, n) => ({
		line: 2 + Math.floor((n / RUNNERS) * (LINES - 3)),
		x: Math.random(),
		speed: 0.018 + Math.random() * 0.03,
	}));

	const resize = () => {
		const rect = canvas.getBoundingClientRect();
		dpr = Math.min(window.devicePixelRatio || 1, 1.5);
		width = Math.max(1, Math.round(rect.width));
		height = Math.max(1, Math.round(rect.height));
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	};

	/** Line i at canvas x, in px, pushed away from the pointer. */
	const yAt = (i, px) => {
		let y = lineY(i, px / width, t) * height;
		if (ptr.pull > 0.001) {
			const dx = px - ptr.x;
			const dy = y - ptr.y;
			const fall = Math.exp(-(dx * dx) / (2 * 150 * 150) - (dy * dy) / (2 * 110 * 110));
			y += Math.sign(dy || 1) * 70 * fall * ptr.pull;
		}
		return y;
	};

	const draw = () => {
		ctx.clearRect(0, 0, width, height);
		const step = Math.max(8, width / 120);

		for (let i = 0; i < LINES; i++) {
			const depth = i / (LINES - 1);
			const grad = ctx.createLinearGradient(0, 0, width, 0);
			grad.addColorStop(0, `rgba(20, 200, 200, ${0.08 + depth * 0.14})`);
			grad.addColorStop(0.55, `rgba(10, 114, 200, ${0.16 + depth * 0.22})`);
			grad.addColorStop(1, `rgba(11, 27, 76, ${0.08 + depth * 0.12})`);
			ctx.strokeStyle = grad;
			ctx.lineWidth = 1 + depth * 0.6;
			ctx.beginPath();
			for (let px = -step; px <= width + step; px += step) {
				const y = yAt(i, px);
				if (px <= -step) ctx.moveTo(px, y);
				else ctx.lineTo(px, y);
			}
			ctx.stroke();
		}

		for (const r of runners) {
			const x = r.x * width;
			const y = yAt(r.line, x);
			const glow = ctx.createRadialGradient(x, y, 0, x, y, 14);
			glow.addColorStop(0, 'rgba(20, 200, 200, 0.55)');
			glow.addColorStop(1, 'rgba(20, 200, 200, 0)');
			ctx.fillStyle = glow;
			ctx.fillRect(x - 14, y - 14, 28, 28);
			ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
			ctx.beginPath();
			ctx.arc(x, y, 1.8, 0, Math.PI * 2);
			ctx.fill();
		}
	};

	const tick = (now) => {
		raf = 0;
		if (!allowed || !visible || document.hidden) return;
		const dt = Math.min(0.1, (now - last) / 1000 || 0);
		if (now - last >= FRAME_MS) {
			last = now;
			t += dt;
			ptr.x += (ptr.tx - ptr.x) * 0.18;
			ptr.y += (ptr.ty - ptr.y) * 0.18;
			ptr.pull += (ptr.target - ptr.pull) * 0.08;
			for (const r of runners) {
				r.x += r.speed * dt;
				if (r.x > 1.05) {
					r.x = -0.05;
					r.speed = 0.018 + Math.random() * 0.03;
				}
			}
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
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
		offMotion();
	};
}
