// Minimal WebGL helpers for the canvas effects: a context, a program, a
// buffer, an attribute binding, a backing store sized to a pixel budget.
import { LITE } from './_device.js';

/** A WebGL context with premultiplied alpha, or null. */
export function getGL(canvas) {
	try {
		return canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: false }) || null;
	} catch {
		return null;
	}
}

export function program(gl, vs, fs) {
	const compile = (type, src) => {
		const s = gl.createShader(type);
		gl.shaderSource(s, src);
		gl.compileShader(s);
		if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
		return s;
	};
	const p = gl.createProgram();
	gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
	gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
	gl.linkProgram(p);
	if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
	const uniforms = {};
	const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
	for (let i = 0; i < n; i++) {
		const info = gl.getActiveUniform(p, i);
		uniforms[info.name] = gl.getUniformLocation(p, info.name);
	}
	return { p, u: uniforms };
}

export function buffer(gl, data) {
	const b = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, b);
	gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
	return b;
}

/** Bind interleaved float attributes: layout [[name, size], …]. */
export function attribs(gl, prog, buf, layout) {
	const stride = layout.reduce((a, [, n]) => a + n, 0) * 4;
	gl.bindBuffer(gl.ARRAY_BUFFER, buf);
	let off = 0;
	for (const [name, size] of layout) {
		const loc = gl.getAttribLocation(prog.p, name);
		if (loc >= 0) {
			gl.enableVertexAttribArray(loc);
			gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
		}
		off += size * 4;
	}
}

/** Size the canvas backing store to its box, within a pixel budget. */
export function fit(canvas, gl, budget = 2.4e6, maxDpr = 2) {
	const r = canvas.getBoundingClientRect();
	const w = Math.max(1, r.width);
	const h = Math.max(1, r.height);
	const dpr = Math.min(window.devicePixelRatio || 1, LITE ? 1.5 : maxDpr, Math.sqrt((LITE ? budget * 0.5 : budget) / (w * h)));
	canvas.width = Math.round(w * dpr);
	canvas.height = Math.round(h * dpr);
	gl.viewport(0, 0, canvas.width, canvas.height);
	return { w, h, dpr };
}

/**
 * A frame loop that runs only on screen, in a visible tab, with motion on.
 * `frame(dt, t)` draws; `still()` draws the resting frame.
 */
export function loop(canvas, { frame, still, fps = 60 }, motion) {
	let raf = 0;
	let last = 0;
	let t = 0;
	let visible = true;
	let allowed = motion.allowed;
	const minDt = 1000 / (LITE ? Math.min(fps, 30) : fps) - 1;
	const tick = (now) => {
		raf = 0;
		if (!allowed || !visible || document.hidden) return;
		if (now - last >= minDt) {
			const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
			last = now;
			t += dt;
			frame(dt, t);
		}
		raf = requestAnimationFrame(tick);
	};
	const start = () => {
		if (raf || !allowed || !visible || document.hidden) return;
		last = performance.now();
		raf = requestAnimationFrame(tick);
	};
	const stop = () => {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
	};
	const io = new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
		if (visible) start();
		else stop();
	});
	io.observe(canvas);
	const onVis = () => (document.hidden ? stop() : start());
	document.addEventListener('visibilitychange', onVis);
	const off = motion.subscribe((ok) => {
		allowed = ok;
		if (ok) start();
		else {
			stop();
			still();
		}
	});
	return () => {
		stop();
		io.disconnect();
		document.removeEventListener('visibilitychange', onVis);
		off();
	};
}
