<script>
	// One canvas effect, loaded on demand. The shell is printed with
	// `data-island-defer`, so this mounts only when it nears the viewport;
	// then it loads the effect's code — the WebGL version when the browser
	// has WebGL, the canvas 2D one otherwise — and runs it on its canvas.
	//
	// An effect module's default export takes (canvas) and returns a cleanup,
	// or null when it cannot run here (no WebGL), in which case the next one
	// is tried. Its settings travel as data-* on the canvas (props.data).
	import { onMount } from 'svelte';

	/** @type {{ effect: string, data?: Record<string, string> }} */
	let { effect, data = {} } = $props();
	let canvas;

	const modules = import.meta.glob('../fx/*.js');

	onMount(() => {
		for (const [k, v] of Object.entries(data)) canvas.dataset[k] = v;
		let stop = null;
		let dead = false;
		(async () => {
			for (const name of [`${effect}-gl`, effect, `${effect}-2d`]) {
				const load = modules[`../fx/${name}.js`];
				if (!load) continue;
				const mod = await load();
				if (dead) return;
				stop = mod.default(canvas);
				if (stop) break;
			}
		})();
		return () => {
			dead = true;
			stop?.();
		};
	});
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>
