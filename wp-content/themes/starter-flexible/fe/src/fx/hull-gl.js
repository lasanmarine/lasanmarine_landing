// The hull effects on the GPU (same behaviour as hull-2d.js):
//   reel — a glowing point cloud on black that settles and resolves into its
//          lines; the pointer turns and tips it.
//   scan — a lighter cloud resolving into lines, in a product window.
//   wire — the finished lines only, turning.
//
// Geometry goes to the GPU once: the cloud as points (position, scatter
// direction, colour), the curves as line segments that carry their fraction
// along the curve so they can be drawn on progressively in the fragment
// shader. A frame sets a few uniforms (turn, tilt, scatter, draw-on
// fractions) and issues two draw calls.
import { motion } from '../lib/stores/motion.svelte.js';
import { getGL, program, buffer, attribs, fit, loop } from './_gl.js';
import { CYCLE, buildCloud, buildCurves, clamp01, ease, reelColour, fromHullData } from './_hull-model.js';
import { LITE } from './_device.js';

const PROJECT = `
uniform vec2 u_res;
uniform float u_rot, u_tilt, u_scale, u_cy;
vec3 project(vec3 q) {
	float cr = cos(u_rot), sr = sin(u_rot), ct = cos(u_tilt), st = sin(u_tilt);
	float x1 = q.x * cr - q.y * sr;
	float y1 = q.x * sr + q.y * cr;
	float y2 = y1 * ct - q.z * st;
	float z2 = y1 * st + q.z * ct;
	float p = 6.0 / (6.0 + y2);
	vec2 s = vec2(u_res.x * 0.5 + x1 * u_scale * p, u_res.y * u_cy - z2 * u_scale * p);
	vec2 clip = s / u_res * 2.0 - 1.0;
	return vec3(clip.x, -clip.y, p);
}`;

const VS_POINTS = `
precision mediump float;
attribute vec3 a_pos;
attribute vec3 a_n;
attribute vec3 a_col;
uniform float u_noise, u_alpha, u_dpr, u_reel, u_size;
varying vec4 v_col;
${PROJECT}
void main() {
	vec3 q = project(a_pos + a_n * u_noise);
	gl_Position = vec4(q.xy, 0.0, 1.0);
	float near = clamp((q.z - 0.85) * 3.0, 0.0, 1.0);
	float a = u_reel > 0.5 ? u_alpha * (0.4 + 0.6 * near) : u_alpha * (0.35 + 0.65 * clamp((q.z - 0.85) * 4.0, 0.0, 1.0));
	gl_PointSize = (u_reel > 0.5 ? 1.4 + near * 1.8 : 1.4) * u_dpr * u_size;
	v_col = vec4(a_col * a, a);
}`;
const FS_POINTS = `
precision mediump float;
varying vec4 v_col;
void main() { gl_FragColor = v_col; }`;

const VS_LINES = `
precision mediump float;
attribute vec3 a_pos;
attribute vec2 a_k;   // fraction along the curve, kind (0 station, 1 waterline, 2 outline)
varying vec2 v_k;
${PROJECT}
void main() {
	vec3 q = project(a_pos);
	gl_Position = vec4(q.xy, 0.0, 1.0);
	v_k = a_k;
}`;
const FS_LINES = `
precision mediump float;
varying vec2 v_k;
uniform float u_sec, u_line, u_fade, u_reel;
void main() {
	float kind = v_k.y;
	float frac = kind < 0.5 ? u_sec : u_line;
	if (v_k.x > frac) discard;
	vec4 c;
	if (u_reel > 0.5) {
		c = kind < 0.5 ? vec4(0.47, 0.94, 0.92, 0.85) : vec4(0.78, 0.86, 1.0, 0.85);
	} else {
		c = kind < 0.5 ? vec4(0.08, 0.78, 0.78, 0.75) : (kind > 1.5 ? vec4(1.0, 1.0, 1.0, 0.9) : vec4(0.3, 0.72, 0.94, 0.7));
	}
	c.a *= u_fade;
	gl_FragColor = vec4(c.rgb * c.a, c.a);
}`;

export default function hullGL(canvas) {
	const gl = getGL(canvas);
	if (!gl) return null;
	let pts;
	let lns;
	try {
		pts = program(gl, VS_POINTS, FS_POINTS);
		lns = program(gl, VS_LINES, FS_LINES);
	} catch {
		return null;
	}
	const mode = ['wire', 'reel'].includes(canvas.dataset.mode) ? canvas.dataset.mode : 'scan';
	const reel = mode === 'reel';
	const zone = canvas.closest('section') || canvas.parentElement;
	const host = canvas.closest('.se-win__body, .se-reel__panel');
	const stages = host ? [...host.querySelectorAll('[data-se-stage]')] : [];
	const look = { yaw: 0, tilt: 0, ty: 0, tt: 0 };
	let w = 0;
	let h = 0;
	let dpr = 1;
	let t = mode === 'scan' ? CYCLE * 0.62 : reel ? CYCLE * 0.1 : 0;
	let stageShown = -1;
	let pBuf = null;
	let pCount = 0;
	let lBuf = null;
	let lCount = 0;

	const upload = (all, curves) => {
		// Phones: a sparser cloud (about half the points) reads better small.
		const cloud = LITE ? all.filter((_, i) => i % 2 === 0) : all;
		const pd = new Float32Array(cloud.length * 9);
		cloud.forEach((p, i) => {
			const c = reel ? reelColour(p.x, p.z) : [110, 200, 255];
			pd.set([p.x, p.y, p.z, p.n[0], p.n[1], p.n[2], c[0] / 255, c[1] / 255, c[2] / 255], i * 9);
		});
		if (pBuf) gl.deleteBuffer(pBuf);
		pBuf = buffer(gl, pd);
		pCount = mode === 'wire' ? 0 : cloud.length;

		const segs = [];
		for (const c of curves) {
			const kind = c.kind === 'station' ? 0 : c.kind === 'wl' ? 1 : 2;
			const n = c.pts.length - 1;
			for (let i = 0; i < n; i++) {
				const a = c.pts[i];
				const b = c.pts[i + 1];
				segs.push(a[0], a[1], a[2], i / n, kind, b[0], b[1], b[2], (i + 1) / n, kind);
			}
		}
		if (lBuf) gl.deleteBuffer(lBuf);
		lBuf = buffer(gl, new Float32Array(segs));
		lCount = segs.length / 5;
	};

	upload(mode === 'wire' ? [] : buildCloud(reel ? 3200 : 2400), buildCurves());
	if (reel && canvas.dataset.hull) {
		fetch(canvas.dataset.hull)
			.then((r) => (r.ok ? r.json() : null))
			.then((data) => {
				if (!data?.cloud?.length) return;
				const real = fromHullData(data);
				upload(real.cloud, real.curves);
			})
			.catch(() => {});
	}

	const setStage = (s) => {
		if (s === stageShown) return;
		stageShown = s;
		stages.forEach((el, i) => el.classList.toggle('is-on', i === s));
	};

	const setView = (prog, rot) => {
		gl.uniform2f(prog.u.u_res, w, h);
		gl.uniform1f(prog.u.u_rot, rot);
		gl.uniform1f(prog.u.u_tilt, (reel ? 0.62 : 0.36) + look.tilt);
		// Upright screens (phones): the hull across nearly the whole width.
		gl.uniform1f(prog.u.u_scale, reel ? (h > w ? w / 2.7 : Math.min(w / 2.9, h / 1.05)) : Math.min(w / 2.75, h / 1.25));
		gl.uniform1f(prog.u.u_cy, reel ? 0.5 : 0.46);
	};

	const draw = (finished = false) => {
		look.yaw += (look.ty - look.yaw) * 0.06;
		look.tilt += (look.tt - look.tilt) * 0.06;
		const rot = (mode === 'wire' ? -0.5 + t * 0.22 : reel ? -0.62 + Math.sin(t * 0.18) * 0.38 : -0.42 + Math.sin(t * 0.22) * 0.32) + look.yaw;
		const phase = finished || mode === 'wire' ? 1 : (t % CYCLE) / CYCLE;
		const noise = finished ? 0 : 1 - ease(clamp01(phase / 0.3));
		const secFrac = ease(clamp01((phase - 0.3) / 0.25));
		const lineFrac = ease(clamp01((phase - 0.55) / 0.25));
		const fadeOut = finished || mode === 'wire' ? 1 : 1 - ease(clamp01((phase - 0.94) / 0.06));
		if (mode !== 'wire') setStage(finished ? 2 : phase < 0.3 ? 0 : phase < 0.62 ? 1 : 2);

		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.enable(gl.BLEND);
		// The reel adds light; the windows lay colour over.
		if (reel) gl.blendFunc(gl.ONE, gl.ONE);
		else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

		if (pCount) {
			gl.useProgram(pts.p);
			attribs(gl, pts, pBuf, [['a_pos', 3], ['a_n', 3], ['a_col', 3]]);
			setView(pts, rot);
			gl.uniform1f(pts.u.u_noise, noise * (reel ? 0.06 : 0.045));
			gl.uniform1f(pts.u.u_alpha, reel ? 1 - 0.55 * lineFrac : 0.85 - 0.6 * lineFrac);
			gl.uniform1f(pts.u.u_dpr, dpr);
			gl.uniform1f(pts.u.u_size, LITE ? 0.8 : 1);
			gl.uniform1f(pts.u.u_reel, reel ? 1 : 0);
			gl.drawArrays(gl.POINTS, 0, pCount);
		}
		if (lCount && (secFrac > 0 || lineFrac > 0)) {
			gl.useProgram(lns.p);
			attribs(gl, lns, lBuf, [['a_pos', 3], ['a_k', 2]]);
			setView(lns, rot);
			gl.uniform1f(lns.u.u_sec, secFrac);
			gl.uniform1f(lns.u.u_line, lineFrac);
			gl.uniform1f(lns.u.u_fade, fadeOut);
			gl.uniform1f(lns.u.u_reel, reel ? 1 : 0);
			gl.drawArrays(gl.LINES, 0, lCount);
		}
	};

	const onMove = (e) => {
		if (!reel) return;
		const r = canvas.getBoundingClientRect();
		look.ty = ((e.clientX - r.left) / r.width - 0.5) * 1.1;
		look.tt = ((e.clientY - r.top) / r.height - 0.5) * 0.5;
	};
	const onLeave = () => {
		look.ty = 0;
		look.tt = 0;
	};
	zone.addEventListener('pointermove', onMove);
	zone.addEventListener('pointerleave', onLeave);

	const resize = () => ({ w, h, dpr } = fit(canvas, gl, reel ? 3.2e6 : 1.6e6, 2));
	resize();
	draw(!motion.allowed);
	const ro = new ResizeObserver(() => {
		resize();
		draw(!motion.allowed);
	});
	ro.observe(canvas);
	const stopLoop = loop(
		canvas,
		{
			fps: reel ? 60 : 30,
			frame: (dt) => {
				t += dt;
				draw();
			},
			still: () => draw(true),
		},
		motion,
	);
	return () => {
		stopLoop();
		ro.disconnect();
		zone.removeEventListener('pointermove', onMove);
		zone.removeEventListener('pointerleave', onLeave);
		if (pBuf) gl.deleteBuffer(pBuf);
		if (lBuf) gl.deleteBuffer(lBuf);
	};
}
