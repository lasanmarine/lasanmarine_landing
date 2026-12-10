// Software Engineering hero: a swirl of coloured particles.
//
// Short rounded dashes orbit an elliptical vortex, inner ones faster, in three
// depth layers (size, brightness and how much they follow the pointer). The
// middle is left clear for the headline. The vortex centre trails the
// pointer on a spring; dashes near the pointer are pushed aside and settle
// back; a press bursts the swirl outward; scrolling spins it up.
//
// Drawn in batches (colour × depth) so ~1800 dashes cost a few dozen strokes
// a frame; runs only on screen in a visible tab; one still frame without
// motion.
import { motion } from '../lib/stores/motion.svelte.js';
import { LITE } from './_device.js';



// Warm → aqua → blue → violet, round the circle.
const STOPS = [
	[11, 27, 76],
	[18, 58, 134],
	[10, 114, 200],
	[77, 163, 232],
	[20, 200, 200],
	[11, 27, 76],
];
const SHADES = 30;
const PALETTE = Array.from({ length: SHADES }, (_, i) => {
	const f = (i / SHADES) * (STOPS.length - 1);
	const a = STOPS[Math.floor(f)];
	const b = STOPS[Math.min(STOPS.length - 1, Math.floor(f) + 1)];
	const k = f - Math.floor(f);
	return `rgb(${a.map((c, j) => Math.round(c + (b[j] - c) * k)).join(',')})`;
});
const LAYERS = [
	{ w: 1.3, a: 0.38, follow: 0.35 },
	{ w: 1.9, a: 0.62, follow: 0.65 },
	{ w: 2.5, a: 0.92, follow: 1 },
];

const smooth = (e0, e1, x) => {
	const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
	return t * t * (3 - 2 * t);
};

export default function seSwirl(canvas) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const host = canvas.closest('section') || canvas.parentElement;
	const compact = canvas.hasAttribute('data-compact');

	let w = 0;
	let h = 0;
	let raf = 0;
	let last = 0;
	let t = 0;
	let visible = true;
	let allowed = motion.allowed;
	let parts = [];
	const buckets = Array.from({ length: LAYERS.length * SHADES }, () => []);
	let burst = 0;
	let spin = 0;
	let lastScroll = window.scrollY;
	const ptr = { x: 0, y: 0, on: 0, target: 0 };
	const centre = { x: 0, y: 0, vx: 0, vy: 0 };

	const RIN = compact ? 0.42 : 0.5;

	const seed = () => {
		const n = Math.round(Math.max(400, Math.min(1200, (w * h) / 900)));
		parts = Array.from({ length: n }, () => {
			const r = RIN - 0.06 + (1.3 - RIN) * Math.random() ** 0.75;
			const th = Math.random() * Math.PI * 2;
			const layer = Math.random() < 0.45 ? 0 : Math.random() < 0.6 ? 1 : 2;
			return {
				r,
				th,
				om: (0.05 + Math.random() * 0.05) / (0.35 + r),
				len: 3 + Math.random() * 5 + layer * 1.5,
				layer,
				hue: ((th / (Math.PI * 2)) * SHADES + (Math.random() - 0.5) * 3 + SHADES) % SHADES,
				ox: 0,
				oy: 0,
				ph: Math.random() * 6.28,
			};
		});
	};

	const resize = () => {
		const rc = canvas.getBoundingClientRect();
		const dpr = Math.min(window.devicePixelRatio || 1, LITE ? 1.25 : 2, 1.5, Math.sqrt(1.8e6 / Math.max(1, rc.width * rc.height)));
		const nw = Math.max(1, rc.width);
		const nh = Math.max(1, rc.height);
		const reseed = !parts.length || Math.abs(nw * nh - w * h) > 0.25 * w * h;
		w = nw;
		h = nh;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (!centre.x) {
			centre.x = w / 2;
			centre.y = h * (compact ? 0.5 : 0.48);
		}
		if (reseed) seed();
	};

	const frame = (dt) => {
		// Centre: a spring toward a point between the middle and the pointer.
		const hx = w / 2 + (ptr.x - w / 2) * 0.3 * ptr.on;
		const hy = h * (compact ? 0.5 : 0.48) + (ptr.y - h * 0.48) * 0.3 * ptr.on;
		centre.vx += (hx - centre.x) * 9 * dt;
		centre.vy += (hy - centre.y) * 9 * dt;
		centre.vx *= 0.86;
		centre.vy *= 0.86;
		centre.x += centre.vx * dt * 10;
		centre.y += centre.vy * dt * 10;

		const scroll = window.scrollY;
		spin = Math.min(3, spin * 0.94 + Math.abs(scroll - lastScroll) * 0.004);
		lastScroll = scroll;
		burst *= Math.pow(0.04, dt);
		const breathe = 1 + 0.025 * Math.sin(t * 0.7);
		const ex = w * (compact ? 0.7 : 0.62);
		const ey = h * (compact ? 0.62 : 0.52);
		const speed = 1 + spin + burst * 4;

		ctx.clearRect(0, 0, w, h);
		ctx.lineCap = 'round';

		// Reused per frame: one flat segment list per (layer, shade).
		for (const b of buckets) b.length = 0;
		for (const p of parts) {
			p.th += p.om * speed * dt;
			const L = LAYERS[p.layer];
			const rr = p.r * breathe * (1 + burst * 0.45 * (0.6 + p.layer * 0.25));
			const cx = w / 2 + (centre.x - w / 2) * L.follow;
			const cy = h / 2 + (centre.y - h / 2) * L.follow - scroll * 0.12 * L.follow;
			let x = cx + Math.cos(p.th) * rr * ex;
			let y = cy + Math.sin(p.th) * rr * ey;

			// Pushed aside near the pointer, easing back after.
			let tx = 0;
			let ty = 0;
			if (ptr.on > 0.02) {
				const dx = x - ptr.x;
				const dy = y - ptr.y;
				const d = Math.hypot(dx, dy);
				if (d < 150 && d > 0.1) {
					const f = (1 - d / 150) ** 2 * 46 * ptr.on;
					tx = (dx / d) * f;
					ty = (dy / d) * f;
				}
			}
			p.ox += (tx - p.ox) * Math.min(1, dt * 8);
			p.oy += (ty - p.oy) * Math.min(1, dt * 8);
			x += p.ox;
			y += p.oy;

			// Clear middle for the type.
			const fade = smooth(RIN - 0.04, RIN + 0.14, rr) * (0.75 + 0.25 * Math.sin(t * 1.3 + p.ph));
			if (fade < 0.06) continue;
			const lvl = Math.min(p.layer, Math.floor(fade * 3 - 0.001));
			if (lvl < 0) continue;

			// Tangent of the orbit, so each dash lies along its path.
			const ax = -Math.sin(p.th) * ex;
			const ay = Math.cos(p.th) * ey;
			const al = Math.hypot(ax, ay) || 1;
			const hx2 = (ax / al) * p.len * 0.5;
			const hy2 = (ay / al) * p.len * 0.5;

			buckets[lvl * SHADES + Math.floor(p.hue)].push(x - hx2, y - hy2, x + hx2, y + hy2);
		}
		for (let key = 0; key < buckets.length; key++) {
			const seg = buckets[key];
			if (!seg.length) continue;
			const lvl = Math.floor(key / SHADES);
			ctx.strokeStyle = PALETTE[key % SHADES];
			ctx.globalAlpha = LAYERS[lvl].a;
			ctx.lineWidth = LAYERS[lvl].w;
			ctx.beginPath();
			for (let i = 0; i < seg.length; i += 4) {
				ctx.moveTo(seg[i], seg[i + 1]);
				ctx.lineTo(seg[i + 2], seg[i + 3]);
			}
			ctx.stroke();
		}
		ctx.globalAlpha = 1;
	};

	const tick = (now) => {
		raf = 0;
		if (!allowed || !visible || document.hidden) return;
		const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
		last = now;
		t += dt;
		ptr.on += (ptr.target - ptr.on) * Math.min(1, dt * 4);
		frame(dt);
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
		const rc = canvas.getBoundingClientRect();
		ptr.x = e.clientX - rc.left;
		ptr.y = e.clientY - rc.top;
		ptr.target = 1;
	};
	const onLeave = () => {
		ptr.target = 0;
	};
	const onDown = (e) => {
		if (e.target.closest('a, button')) return;
		burst = 1;
	};
	host.addEventListener('pointermove', onMove);
	host.addEventListener('pointerleave', onLeave);
	host.addEventListener('pointerdown', onDown);

	resize();
	frame(0);
	const ro = new ResizeObserver(() => {
		resize();
		frame(0);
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
			frame(0);
		}
	});

	return () => {
		stop();
		ro.disconnect();
		io.disconnect();
		document.removeEventListener('visibilitychange', onVis);
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
		host.removeEventListener('pointerdown', onDown);
		offMotion();
	};
}
