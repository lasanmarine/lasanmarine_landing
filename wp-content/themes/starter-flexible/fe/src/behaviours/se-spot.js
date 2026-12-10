// Software Engineering cards: a soft light follows the pointer across the
// card (CSS reads --mx / --my). Pointer only; nothing for touch or keyboard.
export const selector = '[data-se-spot]';

export default function seSpot(card) {
	if (!window.matchMedia?.('(hover: hover)').matches) return null;
	let raf = 0;
	let ev = null;
	const paint = () => {
		raf = 0;
		const r = card.getBoundingClientRect();
		card.style.setProperty('--mx', `${ev.clientX - r.left}px`);
		card.style.setProperty('--my', `${ev.clientY - r.top}px`);
	};
	const onMove = (e) => {
		ev = e;
		if (!raf) raf = requestAnimationFrame(paint);
	};
	card.addEventListener('pointermove', onMove);
	return () => {
		card.removeEventListener('pointermove', onMove);
		if (raf) cancelAnimationFrame(raf);
	};
}
