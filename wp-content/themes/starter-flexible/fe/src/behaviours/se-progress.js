// Software Engineering header: a gradient line that fills as the page is read.
import { viewport } from '../lib/stores/viewport.svelte.js';

export const selector = '[data-se-progress]';

export default function seProgress(bar) {
	const read = () => {
		const max = document.documentElement.scrollHeight - window.innerHeight;
		return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
	};
	const off = viewport.subscribe((_v, p) => bar.style.setProperty('--se-progress', p.toFixed(4)), { read });
	return off;
}
