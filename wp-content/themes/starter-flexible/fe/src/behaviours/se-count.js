// Software Engineering stats count up from zero the first time they are seen.
// The real number is in the markup; motion off leaves it as it is.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-count]';

export default function seCount(el) {
	const target = Number(el.dataset.seCount) || 0;
	if (!motion.allowed || !target) return null;
	el.textContent = '0';
	let raf = 0;
	const io = new IntersectionObserver(([entry]) => {
		if (!entry.isIntersecting) return;
		io.disconnect();
		const start = performance.now();
		const dur = 1600;
		const step = (now) => {
			const p = Math.min(1, (now - start) / dur);
			const eased = 1 - (1 - p) ** 4;
			el.textContent = String(Math.round(target * eased));
			if (p < 1) raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
	});
	io.observe(el);
	return () => {
		io.disconnect();
		if (raf) cancelAnimationFrame(raf);
		el.textContent = String(target);
	};
}
