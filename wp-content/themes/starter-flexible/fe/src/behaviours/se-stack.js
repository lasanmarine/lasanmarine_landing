// Stacking cards: pinned in turn, each new one sliding up over the last,
// the covered one easing back (a little smaller, a little darker).
//
// Two uses: a list marked [data-se-stack] (its <li> are the cards), and runs
// of consecutive feature sections on the Software Engineering pages, which
// are gathered into one .se-feature-stack wrapper here so their pinning ends
// with the run. The covered amount goes to --p on each card (0 … 1); CSS does
// the rest with transform and opacity only.
import { viewport } from '../lib/stores/viewport.svelte.js';

export const selector = '[data-se-stack], .se-stream';

function gatherFeatures(stream) {
	const runs = [];
	let run = [];
	for (const el of [...stream.children]) {
		if (el.classList.contains('se-feature') && !el.classList.contains('se-feature--text')) run.push(el);
		else {
			if (run.length > 1) runs.push(run);
			run = [];
		}
	}
	if (run.length > 1) runs.push(run);
	return runs.map((cards) => {
		const wrap = document.createElement('div');
		wrap.className = 'se-feature-stack';
		cards[0].before(wrap);
		cards.forEach((c, i) => {
			c.style.setProperty('--i', String(i));
			wrap.append(c);
		});
		return wrap;
	});
}

export default function seStack(root) {
	const stacks = root.matches('[data-se-stack]') ? [root] : gatherFeatures(root);
	if (!stacks.length) return null;
	const sets = stacks.map((s) => [...s.children]);
	const last = new WeakMap();

	const read = () => sets.map((cards) => cards.map((c) => c.getBoundingClientRect()));
	const write = (_v, rects) => {
		if (!rects) return;
		sets.forEach((cards, s) => {
			cards.forEach((card, i) => {
				const r = rects[s][i];
				const next = rects[s][i + 1];
				const p = next ? Math.max(0, Math.min(1, (r.bottom - next.top) / Math.max(1, r.height))) : 0;
				const q = Math.round(p * 1000) / 1000;
				if (last.get(card) === q) return;
				last.set(card, q);
				card.style.setProperty('--p', String(q));
			});
		});
	};
	return viewport.subscribe(write, { read });
}
