// Software Engineering reel: as the section scrolls into place, its pinned
// panel opens from an inset card to the full screen. Writes --g (0 → 1) on
// the section from its position, once per frame, through the shared
// viewport store (reads batched before writes). With motion off the panel is
// simply full.
import { viewport } from '../lib/stores/viewport.svelte.js';
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-grow]';

export default function seGrow(section) {
	let last = -1;
	const read = () => section.getBoundingClientRect();
	const write = ({ height: vh }, rect) => {
		if (!rect) return;
		let g = 1;
		if (motion.allowed) {
			// 0 while the top is 60% down the screen, 1 once it is 45% above.
			g = Math.max(0, Math.min(1, (vh * 0.6 - rect.top) / (vh * 1.05)));
			g = g * g * (3 - 2 * g);
		}
		if (Math.abs(g - last) < 0.001) return;
		last = g;
		section.style.setProperty('--g', g.toFixed(4));
		section.classList.toggle('is-full', g > 0.995);
	};
	const off = viewport.subscribe(write, { read });
	const offMotion = motion.subscribe(() => viewport.invalidate());
	return () => {
		off();
		offMotion();
	};
}
