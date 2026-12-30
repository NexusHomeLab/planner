<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, periodAround } from '#lib/day.ts';
	import { formatMonth, formatWeekday } from '#lib/format.ts';
	import { moods } from '#lib/mood.ts';
	import MoodMonth from '#lib/MoodMonth.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const monthEnds = $derived(periodAround(data.day, 'month'));
	const query = $derived(`by=${data.view}`);
	const link = (day: string) => resolve(`/progress?${query}&day=${day}#month`);

	const logged = $derived(data.moodCounts.reduce((sum, count) => sum + count, 0));
	const most = $derived(Math.max(...data.moodCounts));
	const largest = $derived(
		Math.max(...data.moodDifferences.map(({ difference }) => Math.abs(difference)), 0.1)
	);
	const weekdays = $derived(
		['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) => ({
			name,
			value: data.moodByWeekday[i] ?? null
		}))
	);
	const signed = (value: number) => {
		const size = Math.abs(value).toFixed(1);
		return size === '0.0' ? size : `${value < 0 ? '−' : '+'}${size}`;
	};
</script>

<section id="month">
	<div>
		<div class="top">
			<h2>{formatMonth(data.day)}</h2>
			<a
				href={link(addDays(monthEnds[0], -1))}
				class="arrow"
				aria-label="Previous month"
				data-sveltekit-noscroll
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
			</a>
			{#if monthEnds[1] < data.today}
				<a
					href={link(addDays(monthEnds[1], 1))}
					class="arrow"
					aria-label="Next month"
					data-sveltekit-noscroll
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
				</a>
			{/if}
		</div>
		<MoodMonth
			day={data.day}
			today={data.today}
			moods={data.monthMoods}
			habits={data.monthHabits}
			{query}
		/>
		<small>The colour is the day’s mood. A dot is a habit, filled when it was done.</small>

		<div class="day">
			<h3>{formatWeekday(data.day)}</h3>
			{#if data.dayMood}
				<p class="mood">
					<b
						aria-hidden="true"
						style:background="var(--score-{data.dayMood.value})"
						style:color="var(--on-score-{data.dayMood.value})"
					>
						{data.dayMood.value}
					</b>
					{[moods[data.dayMood.value - 1], ...data.dayMood.feelings, ...data.dayMood.tags].join(
						', '
					)}
				</p>
				{#if data.dayMood.note}<p>{data.dayMood.note}</p>{/if}
			{:else}
				<p>No mood logged</p>
			{/if}
			<ul>
				{#each data.dayHabits as { id, name, done } (id)}
					<li class="habit"><i class={{ done }}></i>{name}, {done ? 'done' : 'not done'}</li>
				{/each}
				{#each data.dayAmounts as { id, name, amount } (id)}
					<li><b>{amount}</b> {name}</li>
				{/each}
				{#each data.daySteps as { id, name } (id)}
					<li>Finished: {name}</li>
				{/each}
			</ul>
			<div class="links">
				<a href={resolve(`/?day=${data.day}`)} class="button">Change what’s logged</a>
				<a href={resolve(`/week?day=${data.day}`)} class="pill">See that week</a>
			</div>
		</div>
	</div>

	<div>
		<h3>Moods logged</h3>
		{#if logged === 0}
			<p>Not enough yet</p>
		{:else}
			<small>Days with each mood, from 1 to 10</small>
			<ul class="columns moods">
				{#each data.moodCounts as count, i (i)}
					<li aria-label="Mood {i + 1}: {count} {count === 1 ? 'day' : 'days'}">
						<span class="column">
							<i style:height="{(count / most) * 100}%" style:background="var(--score-{i + 1})"></i>
						</span>
						{i + 1} <b>{count || '–'}</b>
					</li>
				{/each}
			</ul>

			<h3>Average by weekday</h3>
			<ul class="columns">
				{#each weekdays as { name, value } (name)}
					<li>
						<span class="column">
							{#if value !== null}
								<i
									style:height="{(value / 10) * 100}%"
									style:background="var(--score-{Math.round(value)})"
								></i>
							{/if}
						</span>
						{name} <b>{value?.toFixed(1) ?? '–'}</b>
					</li>
				{/each}
			</ul>
		{/if}

		<h3>Mood difference by habit and tag</h3>
		{#if data.moodDifferences.length === 0}
			<p>Not enough yet. It takes {data.neededDays} days with it and {data.neededDays} without.</p>
		{:else}
			<small>Average mood on days with it, minus days without. It doesn’t show a cause.</small>
			<ul>
				{#each data.moodDifferences as { name, difference }, i (i)}
					<li class="difference">
						<span>{name}</span>
						<span class="axis">
							<i
								class={{ lower: difference < 0 }}
								style:width="{(Math.abs(difference) / largest) * 50}%"
							></i>
						</span>
						<b>{signed(difference)}</b>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	section {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
		gap: 30px;
	}

	section > div {
		min-width: 0;
	}

	.top {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 44px;
		margin-bottom: 14px;
	}

	h2 {
		flex: 1;
	}

	h3 {
		margin: 0 0 6px;
		font-size: 19px;
	}

	* + h3 {
		margin-top: 24px;
	}

	p {
		margin: 0;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 15px;
	}

	li b {
		text-align: right;
	}

	.day {
		margin-top: 16px;
		padding: 16px;
		border-radius: var(--radius);
		background: var(--soft);
		overflow-wrap: anywhere;
	}

	.day li {
		padding: 3px 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}

	.mood {
		display: flex;
		gap: 10px;
		align-items: center;
	}

	.mood b {
		flex: none;
		width: 36px;
		border-radius: 2px;
		line-height: 36px;
		text-align: center;
	}

	.habit {
		display: flex;
		gap: 8px;
		align-items: center;
	}

	.habit i {
		flex: none;
		width: 10px;
		height: 10px;
		border: 1.5px solid var(--ink);
		border-radius: 50%;
	}

	.habit .done {
		background: var(--ink);
	}

	.difference {
		display: grid;
		gap: 10px;
		align-items: center;
		padding: 6px 0;
	}

	.columns {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 6px;
		text-align: center;
	}

	.moods {
		grid-template-columns: repeat(10, minmax(0, 1fr));
	}

	.columns b,
	.column {
		display: block;
		text-align: center;
	}

	.column {
		position: relative;
		height: 84px;
		border-bottom: 2px solid var(--line);
	}

	.column i {
		position: absolute;
		inset: auto 0 0;
	}

	.difference {
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) 40px;
		overflow-wrap: anywhere;
	}

	.axis {
		position: relative;
		height: 16px;
		background: linear-gradient(var(--mute), var(--mute)) 50% 0 / 1.5px 100% no-repeat;
	}

	.axis i {
		position: absolute;
		inset: 0 auto 0 50%;
		background: var(--bar);
	}

	.axis .lower {
		inset: 0 50% 0 auto;
		background: var(--mute);
	}
</style>
