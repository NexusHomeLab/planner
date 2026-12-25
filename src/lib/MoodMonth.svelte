<script lang="ts">
	import { resolve } from '$app/paths';
	import { periodAround, weeksOfMonth } from './day.ts';
	import { formatWeekday } from './format.ts';
	import { moods as names } from './mood.ts';

	interface Props {
		/** Any day in the month. */
		day: string;
		today: string;
		/** Values from 1 to 5, by day. */
		moods: Record<string, number>;
		/** Numbers the days and links them to the calendar. Otherwise it's only a small picture. */
		links?: boolean;
	}
	let { day, today, moods, links = false }: Props = $props();

	const month = $derived(periodAround(day, 'month'));
	const days = $derived(weeksOfMonth(day));

	function glass(day: string): string {
		if (day < month[0] || day > month[1]) return 'outside';
		if (day > today) return 'later';
		return `${moods[day] ?? 'empty'}`;
	}
</script>

<!-- The small one is only a picture: write what it says next to it. -->
<div class={['window', { links }]} aria-hidden={!links}>
	{#each days as day (day)}
		{#if !links || day < month[0] || day > month[1]}
			<span style:--glass="var(--glass-{glass(day)})"></span>
		{:else if day > today}
			<span style:--glass="var(--glass-{glass(day)})"><b>{Number(day.slice(8))}</b></span>
		{:else}
			<a
				style:--glass="var(--glass-{glass(day)})"
				href={resolve(`/calendar?day=${day}`)}
				aria-label="{formatWeekday(day)}, {moods[day] ? names[moods[day] - 1] : 'no mood'}"
			>
				<b>{Number(day.slice(8))}</b>
			</a>
		{/if}
	{/each}
</div>

<style>
	.window {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 2px;
		padding: 4px;
		border: 5px solid var(--glass-frame);
		border-radius: 10px;
		background: var(--glass-lead);
	}

	span,
	a {
		aspect-ratio: 1 / 0.86;
		border-radius: 2px;
		background: linear-gradient(118deg, var(--glass-shine) 0 34%, transparent 34.5%) var(--glass);
	}

	.links {
		gap: 4px;
		padding: 6px;
		border-width: 8px;
	}

	a:focus-visible {
		z-index: 1;
	}

	/* The number has its own dark corner, so it can be read on every colour. */
	b {
		display: block;
		width: fit-content;
		padding: 0 5px;
		border-radius: 2px 0 6px;
		background: var(--glass-lead);
		color: var(--glass-empty);
		font-size: 13px;
	}

	@media (max-width: 480px) {
		b {
			padding: 0 3px;
			font-size: 11px;
			line-height: 1.4;
		}
	}
</style>
