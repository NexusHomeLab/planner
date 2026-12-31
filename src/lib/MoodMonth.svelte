<script lang="ts">
	import { resolve } from '$app/paths';
	import { periodAround, weeksOfMonth } from './day.ts';
	import { formatWeekday } from './format.ts';
	import { moods as names } from './mood.ts';

	interface Props {
		/** Any day in the month. */
		day: string;
		today: string;
		/** Values from 1 to 10, by day. */
		moods: Record<string, number>;
		/** Links the days so far to Progress with this query. Otherwise it's only a small picture. */
		query?: string;
		/** By day, whether each habit was done. */
		habits?: Record<string, boolean[]>;
	}
	let { day: chosen, today, moods, query, habits = {} }: Props = $props();

	const month = $derived(periodAround(chosen, 'month'));
	const days = $derived(weeksOfMonth(chosen));

	const isOutside = (day: string) => day < month[0] || day > month[1];
	const back = (day: string) => (moods[day] ? `var(--score-${moods[day]})` : undefined);

	/** What the colour and the dots of a day say, for screen readers. */
	function describe(day: string): string {
		const done = habits[day] ?? [];
		const mood = moods[day] ? names[moods[day] - 1] : 'no mood';
		const count = `${done.filter(Boolean).length} of ${done.length} habits done`;
		return [formatWeekday(day), mood, ...(done.length ? [count] : [])].join(', ');
	}
</script>

<!-- The small one is only a picture: write what it says next to it. -->
<div class={['grid', { links: query }]} aria-hidden={!query}>
	{#if query}
		{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as name (name)}
			<small aria-hidden="true">{name}</small>
		{/each}
	{/if}
	{#each days as day (day)}
		{#if isOutside(day)}
			<span class="outside"></span>
		{:else if !query || day > today}
			<span class={{ later: day > today }} style:background={back(day)}>
				{query ? Number(day.slice(8)) : ''}
			</span>
		{:else}
			<a
				style:background={back(day)}
				style:color={moods[day] && `var(--on-score-${moods[day]})`}
				href={resolve(`/progress?${query}&day=${day}#month`)}
				aria-label={describe(day)}
				aria-current={day === chosen ? 'date' : undefined}
				data-sveltekit-reset="false"
			>
				{Number(day.slice(8))}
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
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 2px;
	}

	.grid > span {
		aspect-ratio: 1;
		background: var(--line);
	}

	.grid > .later {
		opacity: 0.45;
	}

	.grid > .outside {
		visibility: hidden;
	}

	.links {
		gap: 4px;
	}

	.links > :is(a, span) {
		display: grid;
		align-content: space-between;
		padding: 4px 6px;
		aspect-ratio: 1;
		border-radius: 2px;
		color: inherit;
		font-size: 14px;
		font-weight: 600;
		text-decoration: none;
	}

	.links > a {
		background: var(--field);
		box-shadow: inset 0 0 0 1px var(--line);
	}

	.links > .later {
		border: 1px dashed var(--line);
		background: none;
		color: var(--mute);
		opacity: 1;
	}

	small {
		font-size: 13px;
		text-align: center;
	}

	a:focus-visible,
	a[aria-current] {
		z-index: 1;
	}

	a[aria-current]:not(:focus-visible) {
		outline: 2px solid var(--ink);
		outline-offset: 1px;
	}

	.dots {
		display: flex;
		flex-wrap: wrap;
		gap: 3px;
	}

	.dots i {
		width: 6px;
		height: 6px;
		border: 1px solid currentColor;
		border-radius: 50%;
	}

	.dots .done {
		background: currentColor;
	}

	@media (max-width: 480px) {
		.links > :is(a, span) {
			padding: 2px 3px;
			font-size: 12px;
			line-height: 1.3;
		}

		.dots {
			gap: 2px;
		}

		.dots i {
			width: 5px;
			height: 5px;
		}
	}
</style>
