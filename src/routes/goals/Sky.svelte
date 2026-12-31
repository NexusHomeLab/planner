<script lang="ts">
	import { formatShortMonth } from '#lib/format.ts';
	import { backgroundStars, drawSky, placeDates, skySize, starPath } from '#lib/sky.ts';
	import type { Area } from '#lib/stars.ts';

	/** The reached goals as stars. The list below the goals says the same in words. */
	let { areas, wide }: { areas: Area[]; wide: boolean } = $props();

	const { width, height } = $derived(skySize(wide));
	const sky = $derived(drawSky(areas, wide));
	const slot = $derived(width / sky.length);
	const size = $derived(wide ? 4 : 2.8);
	/** There's no room for dates between more of them. */
	const hasDates = $derived(wide && sky.length <= 4);

	/** A long name would run into the next one. */
	function short(name: string): string {
		const most = Math.floor(slot / (wide ? 10 : 8.5));
		return name.length > most ? `${name.slice(0, most - 1).trimEnd()}…` : name;
	}
</script>

<svg class={wide ? 'wide' : 'narrow'} viewBox="0 0 {width} {height}" aria-hidden="true">
	<radialGradient id="glow-{wide}">
		<stop offset="0" stop-color="var(--bronze)" stop-opacity="0.6" />
		<stop offset="1" stop-color="var(--bronze)" stop-opacity="0" />
	</radialGradient>
	{#each backgroundStars(wide) as { x, y, size, light }, i (i)}
		<circle cx={x} cy={y} r={size} fill="var(--marble)" opacity={light} />
	{/each}
	{#each sky as { area, stars }, i (i)}
		{const middle = $derived(slot * (i + 0.5))}
		<path class="joined" d="M{stars.map(({ x, y }) => `${x} ${y}`).join('L')}" />
		{const dates = $derived(hasDates ? placeDates(stars, middle) : [])}
		{#each stars as { id, x, y, day }, j (id)}
			{const date = $derived(dates[j])}
			<g transform="translate({x} {y})">
				<circle r={size * 4.2} fill="url(#glow-{wide})" />
				<path d={starPath(size * 2.5)} fill="var(--stone-1)" />
				{#if date}
					<text class="date" x={date.x} y={date.y} text-anchor={date.anchor}>
						{formatShortMonth(day)}
					</text>
				{/if}
			</g>
		{/each}
		<text class="area" x={middle} y={height - (wide ? 10 : 8)} text-anchor="middle">
			{short(area)}
		</text>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		max-width: 944px;
		margin: auto;
		padding-inline: 8px;
		overflow: visible;
	}

	.narrow {
		display: none;
	}

	.joined {
		fill: none;
		stroke: var(--bronze);
		stroke-width: 1.3;
		opacity: 0.9;
	}

	.date {
		fill: var(--marble-mute);
		font-size: 13px;
	}

	.area {
		fill: var(--bronze);
		font-family: var(--head);
		font-size: 18px;
	}

	.narrow .area {
		font-size: 16px;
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
