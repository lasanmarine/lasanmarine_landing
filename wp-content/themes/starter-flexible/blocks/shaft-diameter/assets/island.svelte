<script>
	// Shaft Diameter — indicative minimum propeller shaft diameter.
	// Power and engine speed each carry a unit select whose value is the factor
	// back to the formula's units (kW, rpm); the formula is lib/shaft.js, the
	// same one the Design Brief uses.
	import { tick } from 'svelte';
	import CopyButton from '$components/CopyButton.svelte';
	import { settle } from '../../power-converter/assets/settle.js';
	import { K3_FROM_15M, K3_UNDER_15M, propellerRpm, shaftDiameter } from '$lib/shaft';
	import { plainNumber, toNumber } from '$lib/format';

	/**
	 * @type {{
	 *   moduleClass: string, ids: Record<string, string>,
	 *   combos: {key: string, label: string, value: number, unitLabel: string, units: {label: string, factor: number, is_default: boolean}[]}[],
	 *   materials: {name: string, yield: number, tensile: number, k3: number}[],
	 *   labels: Record<string, string>, icons: Record<string, string>
	 * }}
	 */
	let { moduleClass, ids, combos, materials, labels, icons } = $props();

	const locale = document.documentElement.lang || undefined;

	// The K3 factors on offer. Picked by id: two materials share a factor, and
	// 316 stainless has the one of a vessel from 15 m.
	const groups = $derived([
		{
			title: labels.byLength,
			rows: [
				{ id: 'from15', name: labels.from15, k3: K3_FROM_15M },
				{ id: 'under15', name: labels.under15, k3: K3_UNDER_15M },
			],
		},
		{
			title: labels.byMaterial,
			rows: materials.map((m, i) => ({
				id: `material-${i}`,
				name: m.name,
				note: `${labels.yield} ${m.yield} · ${labels.tensile} ${m.tensile} N/mm²`,
				k3: m.k3,
			})),
		},
	]);

	const defaults = () => ({
		values: Object.fromEntries(combos.map((c) => [c.key, c.value])),
		factors: Object.fromEntries(combos.map((c) => [c.key, (c.units.find((u) => u.is_default) ?? c.units[0]).factor])),
		ratio: 1,
		picked: 'from15',
		custom: [],
	});

	let form = $state(defaults());
	let customId = 0;
	let listEl = $state();

	const power = $derived((toNumber(form.values.power) ?? NaN) * form.factors.power);
	const engineRpm = $derived((toNumber(form.values.rpm) ?? NaN) * form.factors.rpm);
	const n = $derived(propellerRpm(engineRpm, toNumber(form.ratio) ?? 0));
	const valid = $derived(n !== null && power > 0);

	const diameter = (k3) => (valid ? shaftDiameter(power, n, k3) : null);
	const mm = (d) => (d === null ? '—' : `${d.toFixed(2)} mm`);

	const pickedK3 = $derived(
		toNumber([...groups.flatMap((g) => g.rows), ...form.custom].find((row) => row.id === form.picked)?.k3) ?? 0,
	);
	const d = $derived(diameter(pickedK3));

	const rows = $derived([
		{ id: 'prop-rpm', label: labels.propRpm, text: valid ? `${n.toFixed(2)} rpm` : '—', plain: valid ? plainNumber(n, 2) : null },
		{ id: 'result', label: labels.result, text: mm(d), plain: d === null ? null : plainNumber(d, 2) },
	]);

	async function addCustom() {
		const id = `custom-${++customId}`;
		form.custom.push({ id, k3: '' });
		form.picked = id;
		await tick();
		listEl?.querySelector(`[data-k3="${id}"]`)?.focus();
	}

	function removeCustom(id) {
		form.custom = form.custom.filter((row) => row.id !== id);
		if (form.picked === id) form.picked = 'from15';
	}

	function reset(e) {
		e.preventDefault();
		form = defaults();
	}
</script>

<form class={moduleClass} novalidate onsubmit={(e) => e.preventDefault()} onreset={reset}>
	<div class="pc__grid" data-reveal-stagger=":scope > *">
		<div class="pc__inputs">
			{#each combos as combo (combo.key)}
				<div class="field">
					<label class="field__label" for={ids[combo.key]}>{combo.label}</label>
					<div class="pc__combo">
						<input
							class="field__control"
							id={ids[combo.key]}
							name={combo.key}
							type="number"
							step="any"
							min="0"
							inputmode="decimal"
							bind:value={form.values[combo.key]}
						/>
						<select class="field__control pc__unit" aria-label={combo.unitLabel} bind:value={form.factors[combo.key]}>
							{#each combo.units as unit (unit.label)}
								<option value={unit.factor}>{unit.label}</option>
							{/each}
						</select>
					</div>
				</div>
			{/each}

			<div class="field">
				<label class="field__label" for={ids.ratio}>{labels.ratio}</label>
				<input
					class="field__control"
					id={ids.ratio}
					name="ratio"
					type="number"
					step="any"
					min="0.01"
					inputmode="decimal"
					bind:value={form.ratio}
				/>
			</div>

			<p class="pc__error" hidden={valid}>{labels.error}</p>

			<fieldset class="pc__units" bind:this={listEl}>
				<legend class="field__label">{labels.k3}</legend>
				{#each groups as group (group.title)}
					<p class="sd__group">{group.title}</p>
					<div class="sd__list">
						{#each group.rows as row (row.id)}
							<label class="sd__row">
								<input type="radio" name="k3" value={row.id} bind:group={form.picked} />
								<span class="sd__name">
									{row.name}
									{#if row.note}<small>{row.note}</small>{/if}
								</span>
								<span class="sd__k">{row.k3.toLocaleString(locale, { minimumFractionDigits: 1 })}</span>
								<span class="sd__d">{mm(diameter(row.k3))}</span>
							</label>
						{/each}
					</div>
				{/each}

				<p class="sd__group">{labels.custom}</p>
				<div class="sd__list">
					{#each form.custom as row, i (row.id)}
						<div class="sd__row">
							<input type="radio" name="k3" value={row.id} aria-label={`${labels.custom} ${i + 1}`} bind:group={form.picked} />
							<input
								class="field__control sd__input"
								type="number"
								step="any"
								min="0"
								inputmode="decimal"
								placeholder="K3"
								aria-label={`K3 ${i + 1}`}
								data-k3={row.id}
								bind:value={row.k3}
								onfocus={() => (form.picked = row.id)}
							/>
							<span class="sd__d">{mm(diameter(toNumber(row.k3) ?? 0))}</span>
							<button type="button" class="sd__remove" aria-label={`${labels.remove} ${i + 1}`} onclick={() => removeCustom(row.id)}>
								{@html icons.close}
							</button>
						</div>
					{/each}
					<button type="button" class="sd__add" onclick={addCustom}>
						{@html icons.plus}
						{labels.add}
					</button>
				</div>
			</fieldset>

			<button type="reset" class="btn btn--secondary pc__reset">
				{labels.reset}
				{@html icons.arrow}
			</button>
		</div>

		<div class="pc__results">
			<h2 class="pc__heading">{labels.results}</h2>
			<div class="pc__result-list" aria-live="polite" aria-atomic="true" data-reveal-stagger>
				{#each rows as row (row.id)}
					<div class="pc__result">
						<span class="pc__result-label">{row.label}</span>
						<output use:settle={row.text} class="pc__result-value" aria-label={row.label}>{row.text}</output>
						<CopyButton value={row.plain} label={labels.copy} {icons} />
					</div>
				{/each}
			</div>
		</div>
	</div>
</form>
