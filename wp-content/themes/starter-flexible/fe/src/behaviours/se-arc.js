// Software Engineering statement: icon chips travel left along a shallow
// arc, rising toward the middle and tipping with the curve; endless loop.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-arc]';

const GAP = 106; // px between chip centres
const SPEED = 34; // px per second

export default function seArc(row) {
	const chips = [...row.querySelectorAll('.se-arc__chip')];
	if (!chips.length) return null;
	let w = row.clientWidth;
	let off = 0;
	let raf = 0;
	let last = 0;
	let visible = true;
	const loop = chips.length * GAP;

	const place = () => {
		const mid = w / 2;
		chips.forEach((c, i) => {
			let x = (i * GAP - off) % loop;
			if (x < -GAP) x += loop;
			const d = (x - mid) / Math.max(mid, 1);
			const y = d * d * 64; // lower at the ends
			const rot = d * 10;
			c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
			c.style.opacity = x < -GAP / 2 || x > w + GAP / 2 ? '0' : '1';
		});
	};
	const tick = (now) => {
		raf = 0;
		if (!visible || document.hidden || !motion.allowed) return;
		off += (SPEED * Math.min(0.05, (now - last) / 1000 || 0.016));
		last = now;
		place();
		raf = requestAnimationFrame(tick);
	};
	const start = () => {
		if (raf || !visible || !motion.allowed) return;
		last = performance.now();
		raf = requestAnimationFrame(tick);
	};
	place();
	row.classList.add('is-live');
	const ro = new ResizeObserver(() => {
		w = row.clientWidth;
		place();
	});
	ro.observe(row);
	const io = new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
		if (visible) start();
	});
	io.observe(row);
	const off2 = motion.subscribe((ok) => ok && start());
	return () => {
		if (raf) cancelAnimationFrame(raf);
		ro.disconnect();
		io.disconnect();
		off2();
	};
}
