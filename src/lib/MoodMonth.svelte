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
		/** Links the days so far to Progress with this query. Otherwise it's only a small picture. */
		query?: string;
		/** By day, whether each habit was done. */
		habits?: Record<string, boolean[]>;
	}
	let { day: chosen, today, moods, query, habits = {} }: Props = $props();

	const month = $derived(periodAround(chosen, 'month'));
	const days = $derived(weeksOfMonth(chosen));

	function glass(day: string): string {
		if (day < month[0] || day > month[1]) return 'outside';
		if (day > today) return 'later';
		return `${moods[day] ?? 'empty'}`;
	}

	/** What the colour and the dots of a day say, for screen readers. */
	function describe(day: string): string {
		const done = habits[day] ?? [];
		const mood = moods[day] ? names[moods[day] - 1] : 'no mood';
		const count = `${done.filter(Boolean).length} of ${done.length} habits done`;
		return [formatWeekday(day), mood, ...(done.length ? [count] : [])].join(', ');
	}
</script>

<!-- The small one is only a picture: write what it says next to it. -->
<div class={['window', { links: query }]} aria-hidden={!query}>
	{#if query}
		{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as name (name)}
			<small aria-hidden="true">{name}</small>
		{/each}
	{/if}
	{#each days as day (day)}
		{#if !query || day < month[0] || day > month[1]}
			<span style:--glass="var(--glass-{glass(day)})"></span>
		{:else if day > today}
			<span style:--glass="var(--glass-{glass(day)})"><b>{Number(day.slice(8))}</b></span>
		{:else}
			<a
				style:--glass="var(--glass-{glass(day)})"
				href={resolve(`/progress?${query}&day=${day}#month`)}
				aria-label={describe(day)}
				aria-current={day === chosen ? 'date' : undefined}
				data-sveltekit-noscroll
			>
				<b>{Number(day.slice(8))}</b>
				{#if habits[day]?.length}
					<span class="dots">
						{#each habits[day] as done, i (i)}<i class={{ done }}></i>{/each}
					</span>
				{/if}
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

	.window > * {
		aspect-ratio: 1 / 0.86;
		border-radius: 2px;
		background: linear-gradient(118deg, var(--glass-shine) 0 34%, transparent 34.5%) var(--glass);
	}

	.links {
		gap: 4px;
		padding: 6px;
		border-width: 8px;
	}

	.links > * {
		aspect-ratio: 1;
	}

	.window > small {
		aspect-ratio: auto;
		background: none;
		color: var(--glass-empty);
		font-size: 12px;
		text-align: center;
	}

	a {
		display: grid;
		align-content: space-between;
	}

	a:focus-visible,
	a[aria-current] {
		z-index: 1;
	}

	a[aria-current]:not(:focus-visible) {
		outline: 3px solid var(--accent);
		outline-offset: 1px;
	}

	.dots {
		display: flex;
		flex-wrap: wrap;
		gap: 3px;
		justify-content: center;
		padding: 4px 3px;
		border-radius: 0 0 2px 2px;
		background: var(--glass-lead);
	}

	.dots i {
		width: 6px;
		height: 6px;
		border: 1px solid var(--glass-empty);
		border-radius: 50%;
	}

	.dots .done {
		background: var(--glass-empty);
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
