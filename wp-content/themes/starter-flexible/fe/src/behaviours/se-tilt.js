// Software Engineering windows lean toward the pointer (a few degrees), and
// settle back when it leaves. Pointer devices only, and only with motion on.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-tilt]';

const MAX = 7; // degrees

export default function seTilt(el) {
	if (!window.matchMedia?.('(hover: hover)').matches) return null;
	let raf = 0;
	let ev = null;
	const paint = () => {
		raf = 0;
		if (!motion.allowed || !ev) return;
		const r = el.getBoundingClientRect();
		const x = (ev.clientX - r.left) / r.width - 0.5;
		const y = (ev.clientY - r.top) / r.height - 0.5;
		el.style.setProperty('--ry', `${(x * MAX).toFixed(2)}deg`);
		el.style.setProperty('--rx', `${(-y * MAX).toFixed(2)}deg`);
	};
	const onMove = (e) => {
		ev = e;
		if (!raf) raf = requestAnimationFrame(paint);
	};
	const onLeave = () => {
		ev = null;
		el.style.setProperty('--rx', '0deg');
		el.style.setProperty('--ry', '0deg');
	};
	el.addEventListener('pointermove', onMove);
	el.addEventListener('pointerleave', onLeave);
	return () => {
		el.removeEventListener('pointermove', onMove);
		el.removeEventListener('pointerleave', onLeave);
		if (raf) cancelAnimationFrame(raf);
	};
}
