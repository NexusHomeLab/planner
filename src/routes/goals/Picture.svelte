<script lang="ts">
	import { drawArch, drawRoad, pictureSize } from '#lib/goal-picture.ts';
	import { stonesLaid } from '#lib/temple.ts';
	import type { PageData } from './$types';

	/** An arch for a goal with steps, and a road for one with an amount. */
	let { goal, wide }: { goal: PageData['goals'][number]; wide: boolean } = $props();

	const { width, height } = $derived(pictureSize(wide));
	const share = $derived(goal.reached / goal.target);
	const id = $derived(`${wide ? 'wide' : 'narrow'}-${goal.id}`);
</script>

<!-- What isn't done yet is drawn in bronze lines. The text below says the same in words. -->
<svg
	class={wide ? 'wide' : 'narrow'}
	viewBox="{-width / 2} {3 - height} {width} {height}"
	aria-hidden="true"
>
	{#if goal.steps.length}
		{const arch = $derived(drawArch(goal.steps.length, wide))}
		{const laid = $derived(stonesLaid(share, arch.stones.length))}
		<linearGradient id="shaft-{id}">
			<stop offset="0" stop-color="var(--stone-1)" />
			<stop offset="1" stop-color="var(--stone-4)" />
		</linearGradient>
		{#each arch.shafts as d (d)}<path {d} fill="url(#shaft-{id})" />{/each}
		<path d={arch.tops} fill="var(--stone-1)" />
		<path d={arch.feet} fill="var(--stone-2)" />
		{#snippet stone(d: string, light: number, isKeystone = false)}
			<path
				{d}
				fill={isKeystone
					? 'var(--bronze)'
					: `color-mix(in srgb, var(--stone-1) ${light * 100}%, var(--stone-5))`}
			/>
		{/snippet}
		{#each arch.sides as { d, light } (d)}{@render stone(d, light)}{/each}
		{#each arch.stones as { d, light, isKeystone }, i (i)}
			<path {d} class="lines" />
			<g class={['stone', { off: i >= laid }]}>{@render stone(d, light, isKeystone)}</g>
		{/each}
	{:else}
		{const road = $derived(drawRoad(share, goal.pace, goal.milestones.length, wide))}
		<g fill="none">
			<path d={road.road} class="edge" stroke-width={road.thickness + 1.8} />
			<path d={road.road} class="ground" stroke-width={road.thickness} />
			<path
				d={road.road}
				class="paved"
				stroke-width={road.thickness - 1}
				stroke-dasharray="{road.paved} {road.length * 2}"
			/>
			<path d={road.joints} class="joint" />
		</g>
		<g transform="translate({road.temple.x} {road.temple.y}) scale({wide ? 1 : 0.58})">
			<path
				class={['roof', { reached: share >= 1 }]}
				d="M-27-29 0-44 27-29zM-25-28h50v5h-50zM-29 0h58v4h-58z"
			/>
			<path
				fill="var(--stone-2)"
				d="M-23-23h5v23h-5zM-9.5-23h5v23h-5zM4.5-23h5v23h-5zM18-23h5v23h-5z"
			/>
		</g>
		{#each road.marks as { x, y, passed } (`${x} ${y}`)}
			<path
				class={['mark', { passed }]}
				transform="translate({x} {y}) scale({wide ? 1 : 0.6})"
				d="M-4.5 0v-14q0-5 4.5-5t4.5 5v14z"
			/>
		{/each}
		{#if road.flag}
			<g transform="translate({road.flag.x} {road.flag.y}) scale({wide ? 1 : 0.7})">
				<path class="pole" d="M0 0V-40" />
				<path class="flag" d="M0-40h22l-6 6.5 6 6.5h-22z" />
			</g>
		{/if}
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		overflow: visible;
	}

	.narrow {
		display: none;
	}

	.lines {
		fill: none;
		stroke: var(--bronze-line);
		stroke-width: 0.9;
		opacity: 0.62;
	}

	.stone {
		transition: opacity 0.45s ease-out;
	}

	.off {
		opacity: 0;
	}

	.edge {
		stroke: var(--bronze-line);
		stroke-opacity: 0.7;
	}

	.ground {
		stroke: var(--porphyry-bottom);
	}

	.paved {
		stroke: var(--marble);
		transition: stroke-dasharray 0.45s ease-out;
	}

	.joint {
		stroke: var(--stone-4);
		stroke-opacity: 0.55;
		stroke-width: 0.8;
	}

	.roof {
		fill: var(--marble);
	}

	.reached {
		fill: var(--bronze);
	}

	.mark {
		fill: var(--porphyry-bottom);
		stroke: var(--bronze-line);
	}

	.passed {
		fill: var(--stone-1);
		stroke: var(--stone-4);
	}

	.pole {
		stroke: var(--bronze);
		stroke-width: 1.8;
	}

	.flag {
		fill: var(--flag);
	}

	@media (max-width: 760px) {
		.wide {
			display: none;
		}

		.narrow {
			display: block;
		}
	}
</style>
