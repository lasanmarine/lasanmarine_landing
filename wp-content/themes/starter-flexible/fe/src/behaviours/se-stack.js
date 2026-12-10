// Stacking cards: pinned in turn, each new one sliding up over the last,
// the covered one easing back (a little smaller, a little darker).
//
// Two uses: a list marked [data-se-stack] (its <li> are the cards), and runs
// of consecutive feature sections on the Software Engineering pages, which
// are gathered into one .se-feature-stack wrapper here so their pinning ends
// with the run. The covered amount goes to --p on each card (0 … 1), and
// --k (0 … 1) says how far a card has opened: it grows as the card slides up
// to its pinned place and shrinks back as the next one covers it or the run
// scrolls away (the feature runs open edge to edge with it). CSS does the
// rest with transform and opacity only.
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
	// Each card's pinned offset (its CSS `top`), read again when the width changes.
	let tops = null;
	let tw = -1;

	// Rects for the motion; layout heights (no transform) for the fit below.
	const read = () => ({
		rects: sets.map((cards) => cards.map((c) => c.getBoundingClientRect())),
		hs: sets.map((cards) => cards.map((c) => c.offsetHeight)),
	});
	const set = (card, name, v) => {
		const seen = last.get(card) || {};
		if (seen[name] === v) return;
		seen[name] = v;
		last.set(card, seen);
		card.style.setProperty(name, String(v));
	};
	// A card with --pin (the feature runs) that is taller than the room under
	// the bar is pinned higher, by --fit, so that it scrolls on until its
	// bottom meets the screen's and nothing of it stays hidden under the next.
	const pinOf = (c) => {
		const cs = getComputedStyle(c);
		const pin = parseFloat(cs.getPropertyValue('--pin'));
		return Number.isFinite(pin) ? { pin, fit: true } : { pin: parseFloat(cs.top) || 0, fit: false };
	};
	const write = ({ width: vw, height: vh }, got) => {
		if (!got) return;
		const { rects, hs } = got;
		if (!tops || tw !== vw) {
			tw = vw;
			tops = sets.map((cards) => cards.map(pinOf));
		}
		sets.forEach((cards, s) => {
			cards.forEach((card, i) => {
				const r = rects[s][i];
				const next = rects[s][i + 1];
				const { pin, fit } = tops[s][i];
				const top = fit ? Math.min(pin, Math.round(vh - hs[s][i])) : pin;
				if (fit) set(card, '--fit', `${top}px`);
				const p = next ? Math.max(0, Math.min(1, (r.bottom - next.top) / Math.max(1, r.height))) : 0;
				// Fully open by the time it reaches the bar, wherever it then pins.
				let e = Math.max(0, Math.min(1, (vh - r.top) / Math.max(1, vh - pin)));
				e = e * e * (3 - 2 * e);
				const leave = Math.max(0, Math.min(1, (top - r.top) / Math.max(1, r.height * 0.5)));
				const k = e * (1 - Math.min(1, p * 1.6)) * (1 - leave);
				set(card, '--p', Math.round(p * 1000) / 1000);
				set(card, '--k', Math.round(k * 1000) / 1000);
			});
		});
	};
	return viewport.subscribe(write, { read });
}
