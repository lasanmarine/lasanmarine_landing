// The particle swirl on the GPU (same look as swirl-2d.js). Each dash is a
// quad of six vertices whose attributes never change: radius, start angle,
// angular rate, length, depth layer, colour, phase. The vertex shader works
// out where it is from a handful of uniforms — the swirl's accumulated angle,
// its centre, the pointer, the burst, the scroll — so a frame costs a few
// uniform writes and one draw call, however many dashes there are.
import { motion } from '../lib/stores/motion.svelte.js';
import { getGL, program, buffer, attribs, fit, loop } from './_gl.js';
import { LITE } from './_device.js';

const STOPS = [[11, 27, 76], [18, 58, 134], [10, 114, 200], [77, 163, 232], [20, 200, 200], [11, 27, 76]];
const colourAt = (f) => {
	const x = (((f % 1) + 1) % 1) * (STOPS.length - 1);
	const a = STOPS[Math.floor(x)];
	const b = STOPS[Math.min(STOPS.length - 1, Math.floor(x) + 1)];
	const k = x - Math.floor(x);
	return a.map((c, j) => (c + (b[j] - c) * k) / 255);
};

const VS = `
precision mediump float;
attribute vec4 a_p;   // r, th0, om, len
attribute vec3 a_q;   // layer, phase, -
attribute vec2 a_c;   // end, side (±1)
attribute vec3 a_col;
uniform vec2 u_res;
uniform vec2 u_centre;
uniform vec3 u_ptr;   // x, y, strength
uniform float u_angle, u_t, u_breathe, u_burst, u_rin, u_ex, u_ey, u_scroll;
varying vec4 v_col;
void main() {
	float layer = a_q.x;
	float follow = layer < 0.5 ? 0.35 : (layer < 1.5 ? 0.65 : 1.0);
	float width  = layer < 0.5 ? 1.3  : (layer < 1.5 ? 1.9  : 2.5);
	float alpha  = layer < 0.5 ? 0.38 : (layer < 1.5 ? 0.62 : 0.92);
	float th = a_p.y + a_p.z * u_angle;
	float rr = a_p.x * u_breathe * (1.0 + u_burst * 0.45 * (0.6 + layer * 0.25));
	vec2 c = u_res * 0.5 + (u_centre - u_res * 0.5) * follow - vec2(0.0, u_scroll * 0.12 * follow);
	vec2 pos = c + vec2(cos(th) * rr * u_ex, sin(th) * rr * u_ey);
	vec2 d = pos - u_ptr.xy;
	float dl = length(d);
	if (u_ptr.z > 0.02 && dl < 150.0 && dl > 0.1) pos += d / dl * pow(1.0 - dl / 150.0, 2.0) * 46.0 * u_ptr.z;
	vec2 tg = normalize(vec2(-sin(th) * u_ex, cos(th) * u_ey));
	vec2 nm = vec2(-tg.y, tg.x);
	pos += tg * a_c.x * a_p.w * 0.5 + nm * a_c.y * width * 0.5;
	float fade = smoothstep(u_rin - 0.04, u_rin + 0.14, rr) * (0.75 + 0.25 * sin(u_t * 1.3 + a_q.y));
	float a = fade < 0.06 ? 0.0 : alpha * min(1.0, fade * 1.4);
	vec2 clip = pos / u_res * 2.0 - 1.0;
	gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
	v_col = vec4(a_col * a, a);
}`;
const FS = `
precision mediump float;
varying vec4 v_col;
void main() { gl_FragColor = v_col; }`;

export default function swirlGL(canvas) {
	const gl = getGL(canvas);
	if (!gl) return null;
	let prog;
	try {
		prog = program(gl, VS, FS);
	} catch {
		return null;
	}
	const host = canvas.closest('section') || canvas.parentElement;
	const compact = canvas.dataset.compact === '1';
	const RIN = compact ? 0.42 : 0.5;
	let w = 0;
	let h = 0;
	let count = 0;
	let buf = null;
	let angle = 0;
	let t = 0;
	let burst = 0;
	let spin = 0;
	let lastScroll = window.scrollY;
	const ptr = { x: 0, y: 0, on: 0, target: 0 };
	const centre = { x: 0, y: 0, vx: 0, vy: 0 };

	const build = () => {
		const n = Math.round(Math.max(LITE ? 360 : 600, Math.min(LITE ? 1400 : 2400, (w * h) / (LITE ? 900 : 520))));
		const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
		const data = new Float32Array(n * 6 * 12);
		let o = 0;
		for (let i = 0; i < n; i++) {
			const r = RIN - 0.06 + (1.3 - RIN) * Math.random() ** 0.75;
			const th = Math.random() * Math.PI * 2;
			const layer = Math.random() < 0.45 ? 0 : Math.random() < 0.6 ? 1 : 2;
			const om = (0.05 + Math.random() * 0.05) / (0.35 + r);
			const len = 3 + Math.random() * 5 + layer * 1.5;
			const col = colourAt(th / (Math.PI * 2) + (Math.random() - 0.5) * 0.1);
			const ph = Math.random() * 6.28;
			for (const [e, sd] of corners) {
				data.set([r, th, om, len, layer, ph, 0, e, sd, col[0], col[1], col[2]], o);
				o += 12;
			}
		}
		if (buf) gl.deleteBuffer(buf);
		buf = buffer(gl, data);
		count = n * 6;
	};

	const resize = () => {
		const prev = w * h;
		({ w, h } = fit(canvas, gl, 2.6e6, 2));
		if (!centre.x) {
			centre.x = w / 2;
			centre.y = h * (compact ? 0.5 : 0.48);
		}
		if (!buf || Math.abs(w * h - prev) > 0.25 * prev) build();
	};

	const draw = (dt) => {
		const hx = w / 2 + (ptr.x - w / 2) * 0.3 * ptr.on;
		const hy = h * (compact ? 0.5 : 0.48) + (ptr.y - h * 0.48) * 0.3 * ptr.on;
		centre.vx += (hx - centre.x) * 9 * dt;
		centre.vy += (hy - centre.y) * 9 * dt;
		centre.vx *= 0.86;
		centre.vy *= 0.86;
		centre.x += centre.vx * dt * 10;
		centre.y += centre.vy * dt * 10;
		const scroll = window.scrollY;
		spin = Math.min(3, spin * 0.94 + Math.abs(scroll - lastScroll) * 0.004);
		lastScroll = scroll;
		burst *= Math.pow(0.04, dt);
		angle += (1 + spin + burst * 4) * dt;

		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		gl.useProgram(prog.p);
		attribs(gl, prog, buf, [['a_p', 4], ['a_q', 3], ['a_c', 2], ['a_col', 3]]);
		const u = prog.u;
		gl.uniform2f(u.u_res, w, h);
		gl.uniform2f(u.u_centre, centre.x, centre.y);
		gl.uniform3f(u.u_ptr, ptr.x, ptr.y, ptr.on);
		gl.uniform1f(u.u_angle, angle);
		gl.uniform1f(u.u_t, t);
		gl.uniform1f(u.u_breathe, 1 + 0.025 * Math.sin(t * 0.7));
		gl.uniform1f(u.u_burst, burst);
		gl.uniform1f(u.u_rin, RIN);
		gl.uniform1f(u.u_ex, w * (compact ? 0.7 : 0.62));
		gl.uniform1f(u.u_ey, h * (compact ? 0.62 : 0.52));
		gl.uniform1f(u.u_scroll, scroll);
		gl.drawArrays(gl.TRIANGLES, 0, count);
	};

	const onMove = (e) => {
		const r = canvas.getBoundingClientRect();
		ptr.x = e.clientX - r.left;
		ptr.y = e.clientY - r.top;
		ptr.target = 1;
	};
	const onLeave = () => (ptr.target = 0);
	const onDown = (e) => {
		if (!e.target.closest('a, button')) burst = 1;
	};
	host.addEventListener('pointermove', onMove);
	host.addEventListener('pointerleave', onLeave);
	host.addEventListener('pointerdown', onDown);

	resize();
	draw(0);
	const ro = new ResizeObserver(() => {
		resize();
		draw(0);
	});
	ro.observe(canvas);
	const stopLoop = loop(
		canvas,
		{
			fps: 60,
			frame: (dt, tt) => {
				t = tt;
				ptr.on += (ptr.target - ptr.on) * Math.min(1, dt * 4);
				draw(dt);
			},
			still: () => draw(0),
		},
		motion,
	);
	return () => {
		stopLoop();
		ro.disconnect();
		host.removeEventListener('pointermove', onMove);
		host.removeEventListener('pointerleave', onLeave);
		host.removeEventListener('pointerdown', onDown);
		if (buf) gl.deleteBuffer(buf);
	};
}
