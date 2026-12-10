// SE Steps, laid out sideways: on a wide screen with motion allowed the
// section is pinned for as long as it takes the row of steps to pass, and
// scrolling down moves the row to the left. The section gets its extra
// height (--dist, the row's overflow in px) and the progress (--h, 0 … 1);
// CSS moves the row and fills the rail with transform only. Each step is
// marked .is-lit once it reaches the middle of the screen, which fills its
// numeral. Narrow screens and reduced motion keep the plain list.
import { viewport } from '$lib/stores/viewport.svelte.js';
import { motion } from '$lib/stores/motion.svelte.js';

export const selector = '[data-se-hscroll]';

const WIDE = window.matchMedia('(min-width: 961px)');

export default function seSteps(section) {
	const list = section.querySelector('.se-steps__list');
	const view = section.querySelector('.se-steps__view');
	if (!list || !view) return null;
	const steps = [...list.children];
	let on = false;
	let dist = 0;
	let lastH = -1;
	const lit = new WeakMap();

	const measure = () => {
		// The row's own width against the room it has (transform excluded).
		const cs = getComputedStyle(view);
		const room = view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
		dist = Math.max(0, Math.ceil(list.scrollWidth - room));
		section.style.setProperty('--dist', `${dist}px`);
	};

	const setMode = () => {
		const want = WIDE.matches && motion.allowed;
		if (want === on) return;
		on = want;
		section.classList.toggle('is-h', on);
		if (on) measure();
		else {
			section.style.removeProperty('--dist');
			section.style.removeProperty('--h');
			steps.forEach((s) => s.classList.remove('is-lit'));
			lastH = -1;
		}
		viewport.invalidate();
	};

	const read = () => {
		if (!on) return null;
		return {
			top: section.getBoundingClientRect().top,
			lefts: steps.map((s) => s.getBoundingClientRect().left),
		};
	};
	const write = ({ width: vw }, r) => {
		if (!on || !r) return;
		const h = dist > 0 ? Math.max(0, Math.min(1, -r.top / dist)) : 0;
		if (Math.abs(h - lastH) >= 0.0005) {
			lastH = h;
			section.style.setProperty('--h', h.toFixed(4));
		}
		steps.forEach((s, i) => {
			const now = r.lefts[i] < vw * 0.62 || h > 0.97;
			if (lit.get(s) === now) return;
			lit.set(s, now);
			s.classList.toggle('is-lit', now);
		});
	};

	const ro = new ResizeObserver(() => {
		if (on) measure();
		viewport.invalidate();
	});
	ro.observe(view);
	ro.observe(list);
	WIDE.addEventListener('change', setMode);
	const offMotion = motion.subscribe(setMode);
	setMode();
	const off = viewport.subscribe(write, { read });

	return () => {
		off();
		offMotion();
		ro.disconnect();
		WIDE.removeEventListener('change', setMode);
	};
}
