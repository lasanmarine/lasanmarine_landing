// Software Engineering headings arrive word by word (blur → sharp, rising).
// Text nodes are split into words; an element inside the heading (the
// gradient accent) moves as one piece. CSS: .se-words / .w / .is-in.
export const selector = '[data-se-words]';

export default function seWords(el) {
	// Behaviours can run twice over the same node (islands re-attach): split
	// once, but always watch.
	if (!el.classList.contains('se-words')) split(el);
	if (el.classList.contains('is-in')) return null;

	const io = new IntersectionObserver(
		([entry]) => {
			if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
				el.classList.add('is-in');
				io.disconnect();
			}
		},
		{ rootMargin: '0px 0px -12% 0px' },
	);
	// Watch the whole section, not the heading: a section is too tall for a
	// fast scroll (or a jump) to carry it past without ever being in view.
	io.observe(el.closest('section') || el);
	return () => io.disconnect();
}

function split(el) {
	let i = 0;
	const wrap = (text) => {
		const frag = document.createDocumentFragment();
		text.split(/(\s+)/).forEach((part) => {
			if (!part) return;
			if (/^\s+$/.test(part)) {
				frag.append(part);
				return;
			}
			const w = document.createElement('span');
			w.className = 'w';
			w.style.setProperty('--i', String(i++));
			w.textContent = part;
			frag.append(w);
		});
		return frag;
	};
	[...el.childNodes].forEach((node) => {
		if (node.nodeType === Node.TEXT_NODE) {
			if (node.textContent.trim()) node.replaceWith(wrap(node.textContent));
		} else if (node.nodeType === Node.ELEMENT_NODE) {
			node.classList.add('w');
			node.style.setProperty('--i', String(i++));
		}
	});
	el.classList.add('se-words');
}
