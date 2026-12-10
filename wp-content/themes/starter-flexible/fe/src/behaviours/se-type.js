// Software Engineering statement: the end of the sentence types itself
// through a list (type, hold, delete, next). The first entry is in the markup;
// with motion off it simply stays.
import { motion } from '../lib/stores/motion.svelte.js';

export const selector = '[data-se-type]';

export default function seType(el) {
	let words = [];
	try {
		words = JSON.parse(el.dataset.seType || '[]');
	} catch {
		return null;
	}
	const out = el.querySelector('.se-type__word');
	if (!out || words.length < 2 || !motion.allowed) return null;

	let i = 0;
	let timer = 0;
	let alive = true;
	let visible = false;
	const wait = (ms) => new Promise((r) => (timer = setTimeout(r, ms)));

	const run = async () => {
		while (alive) {
			if (!visible || document.hidden) {
				await wait(400);
				continue;
			}
			await wait(1900);
			const word = words[i];
			for (let n = word.length; n >= 0 && alive; n--) {
				out.textContent = word.slice(0, n);
				await wait(26);
			}
			i = (i + 1) % words.length;
			const next = words[i];
			for (let n = 1; n <= next.length && alive; n++) {
				out.textContent = next.slice(0, n);
				await wait(48 + Math.random() * 40);
			}
		}
	};
	const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
	io.observe(el);
	run();
	return () => {
		alive = false;
		clearTimeout(timer);
		io.disconnect();
		out.textContent = words[0];
	};
}
