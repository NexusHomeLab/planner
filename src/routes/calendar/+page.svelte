<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { addDays, periodAround, weeksOfMonth } from '#lib/day.ts';
	import { formatMonth, formatTime, formatWeekday } from '#lib/format.ts';
	import { moods } from '#lib/mood.ts';
	import MoodIcon from '#lib/MoodIcon.svelte';
	import Toast from '#lib/Toast.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const month = $derived(periodAround(data.day, 'month'));
	const days = $derived(weeksOfMonth(data.day));
	const mood = $derived(data.moods.get(data.day));
	const valueOn = (day: string) => data.moods.get(day)?.value;
	const eventsOn = (day: string) => data.events.filter((event) => event.day === day);
	const link = (day: string) => resolve(`/calendar?day=${day}`);

	/** What the picture and the marks of a day say, for screen readers. */
	function describe(day: string): string {
		const dots = data.habitDots[day] ?? [];
		const events = eventsOn(day).length;
		const value = valueOn(day);
		return [
			formatWeekday(day),
			value && moods[value - 1],
			dots.length && `${dots.filter(Boolean).length} of ${dots.length} habits done`,
			events && `${events} ${events === 1 ? 'event' : 'events'}`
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
						{#if eventsOn(day).length}<i class="event"></i>{/if}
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
		<small>
			The picture is that day’s mood. Dots are habits done, and a square marks an event.
		</small>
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

		<h3>Events</h3>
		{#each eventsOn(data.day) as { id, time, title } (id)}
			<form method="POST" action="?/removeEvent&day={data.day}" class="line" {@attach enhance()}>
				<input type="hidden" name="event" value={id} />
				<span>
					{#if time}<b>{formatTime(time)}</b>{/if}
					{title}
				</span>
				<button class="quiet" aria-label="Remove {title}">Remove</button>
			</form>
		{:else}
			<p class="mute">None on this day.</p>
		{/each}
		<form method="POST" action="?/addEvent&day={data.day}" class="fields" {@attach enhance()}>
			<div class="wide">
				<label for="title">New event</label>
				<input id="title" name="title" maxlength="80" placeholder="Family lunch" required />
			</div>
			<div>
				<label for="time">Time, if it has one</label>
				<input id="time" name="time" type="time" />
			</div>
			<button class="button">Add event</button>
		</form>
	</section>
</main>

<Toast message={form?.message} />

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

	.event {
		position: absolute;
		top: 5px;
		right: 5px;
		width: 11px;
		height: 11px;
		border: 2px solid var(--ink);
		border-radius: 3px;
		background: var(--accent);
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

	h3 {
		margin-top: 16px;
		font-size: 19px;
	}

	.line {
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		overflow-wrap: anywhere;
	}

	.fields {
		margin-top: 16px;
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

		.event {
			top: -3px;
			right: -3px;
		}
	}
</style>
