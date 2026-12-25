<script lang="ts">
	import { addDays, daysBetween, periodAround } from './day.ts';

	interface Props {
		/** Any day in the month. */
		day: string;
		today: string;
		/** Values from 1 to 5, by day. */
		moods: Record<string, number>;
	}
	let { day, today, moods }: Props = $props();

	/** The weeks around the month, so the window is always a rectangle. */
	const month = $derived(periodAround(day, 'month'));
	const first = $derived(periodAround(month[0], 'week')[0]);
	const last = $derived(periodAround(month[1], 'week')[1]);
	const days = $derived(
		Array.from({ length: daysBetween(first, last) + 1 }, (_, i) => addDays(first, i))
	);

	function glass(day: string): string {
		if (day < month[0] || day > month[1]) return 'outside';
		if (day > today) return 'later';
		return `${moods[day] ?? 'empty'}`;
	}
</script>

<!-- Only a picture: write what it says next to it. -->
<div class="window" aria-hidden="true">
	{#each days as day (day)}
		<span style:--glass="var(--glass-{glass(day)})"></span>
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

	span {
		aspect-ratio: 1 / 0.86;
		border-radius: 2px;
		background: linear-gradient(118deg, var(--glass-shine) 0 34%, transparent 34.5%) var(--glass);
	}
</style>
