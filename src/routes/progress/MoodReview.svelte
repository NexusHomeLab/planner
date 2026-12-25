<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, periodAround } from '#lib/day.ts';
	import { formatMonth } from '#lib/format.ts';
	import { moods } from '#lib/mood.ts';
	import MoodIcon from '#lib/MoodIcon.svelte';
	import MoodMonth from '#lib/MoodMonth.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const monthEnds = $derived(periodAround(data.month, 'month'));
	const link = (day: string) =>
		resolve(`/progress?weeks=${data.count}&per=${data.per}&month=${day.slice(0, 7)}`);

	const logged = $derived(data.moodCounts.reduce((sum, count) => sum + count, 0));
	const share = (value: number) => `${Math.round((data.moodCounts[value - 1] / logged) * 100)}%`;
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

<section class="card">
	<div>
		<div class="top">
			<h2>Mood in {formatMonth(data.month)}</h2>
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
		<MoodMonth day={data.month} today={data.today} moods={data.monthMoods} links />
	</div>

	<div>
		<h3>Moods logged</h3>
		{#if logged === 0}
			<p>Not enough yet</p>
		{:else}
			<ul>
				{#each [5, 4, 3, 2, 1] as value (value)}
					<li class="logged">
						<MoodIcon {value} />
						{moods[value - 1]}
						<span class="track">
							<i style:width={share(value)} style:background="var(--glass-{value})"></i>
						</span>
						<b>{share(value)}</b>
					</li>
				{/each}
			</ul>

			<h3>Average by weekday</h3>
			<ul class="weekdays">
				{#each weekdays as { name, value } (name)}
					<li>
						<span class="column">
							{#if value !== null}
								<i
									style:height="{(value / 5) * 100}%"
									style:background="var(--glass-{Math.round(value)})"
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
			<p>Not enough yet</p>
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

	.logged,
	.difference {
		display: grid;
		gap: 10px;
		align-items: center;
		padding: 6px 0;
	}

	.logged {
		grid-template-columns: 28px 48px 1fr 44px;
	}

	.track {
		overflow: hidden;
		height: 16px;
		border-radius: 5px;
		background: var(--line);
	}

	.track i {
		display: block;
		height: 100%;
	}

	.weekdays {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 6px;
		text-align: center;
	}

	.weekdays b,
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
		border-radius: 4px 4px 0 0;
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
		border-radius: 0 4px 4px 0;
		background: var(--accent);
	}

	.axis .lower {
		inset: 0 50% 0 auto;
		border-radius: 4px 0 0 4px;
		background: var(--within);
	}
</style>
