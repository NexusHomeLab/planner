<script lang="ts">
	/** The weather for a mood, from 1 to 10. Two values share a picture, so its name must be written next to it. */
	let { value }: { value: number } = $props();
	const weather = $derived(Math.ceil(value / 2));
</script>

{#snippet cloud(color: string, x = 0, y = 0)}
	<path
		transform="translate({x} {y})"
		d="M14 36a9 9 0 0 1 0-18 13 13 0 0 1 24-3 10.5 10.5 0 0 1 0 21z"
		fill="var(--{color})"
	/>
{/snippet}

{#snippet sun(x: number, y: number, r: number)}
	<circle cx={x} cy={y} r={r + 4} fill="var(--sun)" opacity=".4" />
	<circle cx={x} cy={y} {r} fill="var(--sun)" />
{/snippet}

<svg viewBox="0 0 48 48" aria-hidden="true">
	{#if weather === 1}
		{@render cloud('cloud-dark', 0, -6)}
		<path d="M15 34l-3 8M25 34l-3 8M35 34l-3 8" stroke="var(--rain)" stroke-width="3.2" />
	{:else if weather === 2}
		{@render cloud('cloud-grey', 2, -6)}
		{@render cloud('cloud-light', -3, 3)}
	{:else if weather === 3}
		{@render sun(32, 16, 9)}
		{@render cloud('cloud', -2, 4)}
	{:else if weather === 4}
		{@render sun(24, 24, 13)}
	{:else}
		<g fill="none" stroke-width="4.5">
			<path d="M5 38a19 19 0 0 1 38 0" stroke="var(--rainbow-1)" />
			<path d="M9.5 38a14.5 14.5 0 0 1 29 0" stroke="var(--sun)" />
			<path d="M14 38a10 10 0 0 1 20 0" stroke="var(--rainbow-3)" />
		</g>
		<g transform="translate(-6 20) scale(.52)">{@render cloud('cloud')}</g>
		<g transform="translate(26 20) scale(.52)">{@render cloud('cloud')}</g>
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		overflow: visible;
		stroke-linecap: round;
	}
</style>
