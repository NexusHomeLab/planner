<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, periodAround, weeksOfMonth } from '#lib/day.ts';
	import { formatMonth, formatWeekday } from '#lib/format.ts';
	import { moods } from '#lib/mood.ts';
	import MoodIcon from '#lib/MoodIcon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const month = $derived(periodAround(data.day, 'month'));
	const days = $derived(weeksOfMonth(data.day));
	const mood = $derived(data.moods.get(data.day));
	const valueOn = (day: string) => data.moods.get(day)?.value;
	const link = (day: string) => resolve(`/calendar?day=${day}`);

	/** What the picture and the marks of a day say, for screen readers. */
	function describe(day: string): string {
		const dots = data.habitDots[day] ?? [];
		const value = valueOn(day);
		return [
			formatWeekday(day),
			value && moods[value - 1],
			dots.length && `${dots.filter(Boolean).length} of ${dots.length} habits done`
		]
			.filter(Boolean)
			.join(', ');
	}
</script>

<svelte:head>
	<title>{formatMonth(data.day)} · Our days</title>
</svelte:head>

<main class="page">
	<section class="card">
		<div class="top">
			<h1>{formatMonth(data.day)}</h1>
			<a href={link(addDays(month[0], -1).slice(0, 8) + '01')} aria-label="Previous month">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
			</a>
			<a href={link(addDays(month[1], 1))} aria-label="Next month">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
			</a>
		</div>
		<div class="grid names" aria-hidden="true">
			{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as name (name)}
				<span>{name}</span>
			{/each}
		</div>
		<div class="grid">
			{#each days as day (day)}
				{#if day < month[0] || day > month[1]}
					<span></span>
				{:else}
					<a
						href={link(day)}
						class={['day', { later: day > data.today }]}
						style:--glass={valueOn(day) && `var(--glass-${valueOn(day)})`}
						aria-label={describe(day)}
						aria-current={day === data.day ? 'date' : undefined}
						data-sveltekit-noscroll
					>
						{Number(day.slice(8))}
						<span class="mood">
							{#if valueOn(day)}<MoodIcon value={valueOn(day)!} />{/if}
						</span>
						<span class="dots">
							{#each data.habitDots[day] ?? [] as done, i (i)}<i class={{ done }}></i>{/each}
						</span>
					</a>
				{/if}
			{/each}
		</div>
		<small> The picture is that day’s mood. Dots are habits done. </small>
	</section>

	<section class="card" aria-labelledby="day">
		<h2 id="day">{formatWeekday(data.day)}</h2>
		{#if data.day <= data.today}
			<p class="mute">
				{mood ? [moods[mood.value - 1], ...mood.tags].join(', ') : 'No mood logged'}
			</p>
			{#if mood?.note}<p class="notice">{mood.note}</p>{/if}
			<ul>
				{#each data.habits as { id, name, done } (id)}
					<li class={{ mute: !done }}>{name}, {done ? 'done' : 'not done'}</li>
				{/each}
				{#each data.amounts as { id, name, amount } (id)}
					<li><b>{amount}</b> {name}</li>
				{/each}
			</ul>
			<a class="open" href={resolve(`/?day=${data.day}`)}>Change what’s logged</a>
		{/if}
	</section>
</main>

<style>
	.page h1 {
		flex: 1;
		font-size: clamp(24px, 4vw, 38px);
	}

	.top {
		display: flex;
		gap: 8px;
		align-items: center;
		margin-bottom: 16px;
	}

	.top a {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: 50%;
		background: var(--soft);
		color: inherit;
	}

	.top svg {
		width: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 6px;
		margin-bottom: 6px;
	}

	.names,
	.mute {
		color: var(--mute);
	}

	.names {
		font-size: 14px;
		text-align: center;
	}

	.day {
		position: relative;
		display: grid;
		justify-items: center;
		min-height: 60px;
		padding: 6px 2px;
		border: 1.5px solid var(--line);
		border-radius: 12px;
		background: var(--card);
		color: inherit;
		font-size: 14px;
		font-weight: 600;
		text-decoration: none;
	}

	.day[style] {
		border-color: transparent;
		/* theme.test.ts checks that text on this can be read. */
		background: color-mix(in srgb, var(--glass) 35%, var(--card));
	}

	.later {
		border-color: transparent;
		background: var(--soft);
		font-weight: 400;
	}

	.day[aria-current] {
		outline: 3px solid var(--ink);
		outline-offset: 1px;
	}

	.day:focus-visible {
		outline-color: var(--focus);
	}

	.mood {
		width: min(100%, 52px);
		aspect-ratio: 1;
	}

	.dots {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
		justify-content: center;
		min-height: 5px;
	}

	.dots i {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink) 25%, transparent);
	}

	.dots .done {
		background: var(--ink);
	}

	p {
		margin: 6px 0 0;
	}

	ul {
		margin: 14px 0 0;
		padding: 0;
		list-style: none;
	}

	.open {
		display: inline-block;
		padding: 10px 0;
		color: inherit;
		font-weight: 600;
	}

	@media (min-width: 960px) {
		.page {
			grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr);
			align-items: start;
		}
	}

	@media (max-width: 480px) {
		.card {
			padding: 18px;
		}

		.grid {
			gap: 4px;
		}
	}
</style>
