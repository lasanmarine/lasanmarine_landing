// Home hero: a lines plan that draws itself, as a plotter would.
//
// One hull, three views laid out the way a lines plan is: the profile above,
// the half-breadth plan below it, the body plan to the right (aft sections on
// the left of its centreline, forward ones on the right), and a title block.
// Guides first (stations, waterlines), then the hull lines, one after the
// other (CSS: .hl-draw with --d). Over the drawing the pointer gets a CAD
// crosshair that reads station and height.
//
// Decorative (aria-hidden): the hero's text says what the company does.

export const selector = '[data-hero-lines]';

const NS = 'http://www.w3.org/2000/svg';

// Hull, in fractions of the length (L = 1).
const B = 0.32;
const D = 0.19;
const LM = 24; // metres, for the readout and the title block

function halfBreadth(u) {
	const s = 2 * u - 1;
	return s > 0 ? (B / 2) * Math.max(0, 1 - s ** 1.7) : (B / 2) * (1 - 0.55 * (-s) ** 4);
}
function sheer(u) {
	return D * (1 + 0.35 * Math.max(0, (u - 0.6) / 0.4) ** 2 + 0.06 * (1 - u) ** 2);
}
function fullness(u) {
	return 2.6 - 1.8 * Math.max(0, (u - 0.55) / 0.45);
}
/** Half-breadth of the section at u, at height z (absolute). */
function width(u, z) {
	const zf = Math.max(0, z / sheer(u));
	return halfBreadth(u) * Math.min(1, (zf * 1.05) ** (1 / fullness(u)));
}

// Sheet layout (viewBox 1000 × 660).
const S = 640; // px per L
const PX = 40; // profile / half-breadth: x of u = 0
const BL = 236; // profile baseline
const CL = 300; // half-breadth centreline
const BX = 858; // body plan centreline

const ux = (u) => PX + u * S;
const zy = (z) => BL - z * S;

function el(name, attrs, parent) {
	const n = document.createElementNS(NS, name);
	for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
	parent?.append(n);
	return n;
}
const pathD = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

export default function heroLines(svg) {
	if (svg.childElementCount) return null; // already drawn (behaviours can re-attach)

	let delay = 0;
	const draw = (d, cls, step = 0.12) => {
		const p = el('path', { d, class: `hl-draw ${cls}`, pathLength: 1 }, svg);
		p.style.setProperty('--d', `${delay.toFixed(2)}s`);
		delay += step;
		return p;
	};

	// Sheet grid and frame.
	const grid = el('g', { class: 'hl-grid' }, svg);
	for (let x = 0; x <= 1000; x += 20) el('line', { x1: x, y1: 0, x2: x, y2: 660, class: x % 100 ? '' : 'major' }, grid);
	for (let y = 0; y <= 660; y += 20) el('line', { x1: 0, y1: y, x2: 1000, y2: y, class: y % 100 ? '' : 'major' }, grid);

	// Guides: stations through profile and half-breadth, waterlines through
	// profile and body plan, centrelines, baseline.
	const wls = [0.25, 0.5, 0.75, 1].map((f) => f * D);
	for (let k = 0; k <= 10; k++) {
		const x = ux(k / 10);
		draw(`M${x} ${zy(D * 1.42)} L${x} ${CL + 112}`, 'hl-guide', 0.03);
		const t = el('text', { x, y: CL + 134, class: 'hl-text', 'text-anchor': 'middle' }, svg);
		t.textContent = String(k);
	}
	wls.forEach((z, i) => {
		draw(`M${ux(0) - 10} ${zy(z)} L${ux(1) + 10} ${zy(z)}`, 'hl-guide', 0.03);
		draw(`M${BX - 118} ${zy(z)} L${BX + 118} ${zy(z)}`, 'hl-guide', 0.03);
		const t = el('text', { x: ux(0) - 14, y: zy(z) + 4, class: 'hl-text', 'text-anchor': 'end' }, svg);
		t.textContent = `WL${i + 1}`;
	});
	draw(`M${ux(0) - 10} ${BL} L${ux(1) + 10} ${BL}`, 'hl-base', 0.05);
	draw(`M${BX - 118} ${BL} L${BX + 118} ${BL}`, 'hl-base', 0.05);
	draw(`M${ux(0) - 10} ${CL} L${ux(1) + 10} ${CL}`, 'hl-base', 0.05);
	draw(`M${BX} ${zy(D * 1.5)} L${BX} ${BL + 12}`, 'hl-base', 0.1);
	for (const [x, y, s] of [[ux(1) + 16, BL + 4, 'BL'], [ux(1) + 16, CL + 4, 'CL'], [BX + 6, zy(D * 1.5) + 2, 'CL']]) {
		const t = el('text', { x, y, class: 'hl-text' }, svg);
		t.textContent = s;
	}

	delay += 0.2;

	// Profile: keel, stem, transom, sheer.
	const prof = [];
	prof.push([ux(0), zy(sheer(0))], [ux(0), zy(D * 0.32)], [ux(0.05), zy(0)], [ux(0.86), zy(0)]);
	for (let j = 1; j <= 16; j++) {
		const a = j / 16;
		const u = 0.86 + 0.14 * a ** 0.6;
		prof.push([ux(u), zy(sheer(1) * a ** 1.4)]);
	}
	draw(pathD(prof), 'hl-hull', 0.25);
	const sh = [];
	for (let j = 0; j <= 60; j++) sh.push([ux(j / 60), zy(sheer(j / 60))]);
	draw(pathD(sh), 'hl-hull hl-sheer', 0.35);

	// Half-breadth plan: each waterline, then the deck line.
	[...wls.slice(0, 3), null].forEach((z) => {
		const pts = [];
		for (let j = 0; j <= 60; j++) {
			const u = j / 60;
			pts.push([ux(u), CL + (z === null ? halfBreadth(u) : width(u, z)) * S]);
		}
		draw(pathD(pts), z === null ? 'hl-hull hl-sheer' : 'hl-hull', 0.18);
	});

	// Body plan: aft stations on the left, forward on the right.
	for (let k = 0; k <= 10; k++) {
		const u = k / 10;
		const side = u < 0.5 ? -1 : 1;
		const pts = [];
		for (let j = 0; j <= 24; j++) {
			const z = (j / 24) * sheer(u);
			pts.push([BX + side * width(u, z) * S, zy(z)]);
		}
		draw(pathD(pts), u === 0.5 ? 'hl-hull hl-sheer' : 'hl-hull', 0.08);
	}

	// Title block.
	const tb = el('g', { class: 'hl-title' }, svg);
	tb.style.setProperty('--d', `${(delay + 0.2).toFixed(2)}s`);
	el('rect', { x: 620, y: 500, width: 360, height: 124 }, tb);
	el('line', { x1: 620, y1: 542, x2: 980, y2: 542 }, tb);
	el('line', { x1: 800, y1: 542, x2: 800, y2: 624 }, tb);
	const rows = [
		[636, 527, 'LASAN MARINE · LINES PLAN', 'hl-tb-head'],
		[636, 572, `Lmax  ${LM.toFixed(2)} m`],
		[636, 604, `B     ${(B * LM).toFixed(2)} m`],
		[816, 572, `D     ${(D * LM).toFixed(2)} m`],
		[816, 604, 'SCALE 1:50'],
	];
	for (const [x, y, s, c] of rows) {
		const t = el('text', { x, y, class: c || '' }, tb);
		t.textContent = s;
	}

	// Crosshair and readout.
	const cross = el('g', { class: 'hl-cross' }, svg);
	const vx = el('line', { y1: 0, y2: 660 }, cross);
	const hy = el('line', { x1: 0, x2: 1000 }, cross);
	const dot = el('circle', { r: 3.5 }, cross);
	const tagBg = el('rect', { rx: 4, height: 26 }, cross);
	const tag = el('text', {}, cross);

	const host = svg.closest('.hero__plan') || svg;
	const onMove = (e) => {
		const m = svg.getScreenCTM();
		if (!m) return;
		const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
		const x = Math.max(0, Math.min(1000, p.x));
		const y = Math.max(0, Math.min(660, p.y));
		vx.setAttribute('x1', x);
		vx.setAttribute('x2', x);
		hy.setAttribute('y1', y);
		hy.setAttribute('y2', y);
		dot.setAttribute('cx', x);
		dot.setAttribute('cy', y);
		const u = (x - PX) / S;
		const inProfile = u >= 0 && u <= 1;
		const label = inProfile
			? `St ${(u * 10).toFixed(1)}  ·  x ${(u * LM).toFixed(2)} m  ·  z ${(((BL - y) / S) * LM).toFixed(2)} m`
			: `y ${(((x - BX) / S) * LM).toFixed(2)} m  ·  z ${(((BL - y) / S) * LM).toFixed(2)} m`;
		tag.textContent = label;
		const tx = x > 700 ? x - 12 : x + 12;
		tag.setAttribute('x', tx);
		tag.setAttribute('y', y - 14);
		tag.setAttribute('text-anchor', x > 700 ? 'end' : 'start');
		const w = label.length * 7.6 + 16;
		tagBg.setAttribute('width', w);
		tagBg.setAttribute('x', x > 700 ? tx - w + 7 : tx - 7);
		tagBg.setAttribute('y', y - 32);
		cross.classList.add('is-on');
	};
	const onLeave = () => cross.classList.remove('is-on');
	host.addEventListener('pointermove', onMove);
	host.addEventListener('pointerleave', onLeave);
	return () => {
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
	};
}
