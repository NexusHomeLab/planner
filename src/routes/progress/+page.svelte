<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { partOf } from '#lib/review.ts';
	import ProgressBar from '#lib/ProgressBar.svelte';
	import Toast from '#lib/Toast.svelte';
	import { addDays } from '#lib/day.ts';
	import { formatPeriod, goalStatus } from '#lib/format.ts';
	import BudgetAverages from './BudgetAverages.svelte';
	import Change from './Change.svelte';
	import HabitAverages from './HabitAverages.svelte';
	import MoodReview from './MoodReview.svelte';
	import PartLabels from './PartLabels.svelte';
	import TotalRow from '../TotalRow.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const link = (day: string) => resolve(`/progress?by=${data.view}&day=${day}`);
	const percent = (share: number) => `${Math.round(share * 100)}%`;
	const points = (share: number) => `${Math.round(share * 100)} pts`;
	const oneDecimal = (value: number) => value.toFixed(1);

	const summary = $derived([
		{ name: 'Habits done', ...data.summary.habits, full: 1, text: percent, size: points },
		{ name: 'Within budget', ...data.summary.budgets, full: 1, text: percent, size: points },
		{ name: 'Average mood', ...data.summary.mood, full: 10, text: oneDecimal, size: oneDecimal },
		{ name: 'Days checked in', ...data.summary.checkedIn, full: 1, text: percent, size: points }
	]);
</script>

<svelte:head>
	<title>Progress · Pillar</title>
</svelte:head>

<main class="page">
	<h1>Progress</h1>
	<div class="range">
		<div class="top">
			<a href={link(addDays(data.span.first, -1))} class="arrow" aria-label="Previous {data.view}">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
			</a>
			<h2>{formatPeriod(data.span.first, data.span.last, data.view)}</h2>
			{#if data.nextDay}
				<a href={link(data.nextDay)} class="arrow" aria-label="Next {data.view}">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
				</a>
			{/if}
		</div>
		<div class="segments" role="group" aria-label="Show a">
			{#each ['week', 'month', 'year'] as view (view)}
				<a
					href={resolve(`/progress?by=${view}&day=${data.day}`)}
					aria-current={data.view === view ? 'true' : undefined}
					data-sveltekit-noscroll
				>
					{view[0].toUpperCase() + view.slice(1)}
				</a>
			{/each}
		</div>
	</div>
	<small>
		{data.span.until < data.span.last
			? `Up to today, compared with the same part of the ${data.view} before.`
			: `Compared with the ${data.view} before.`}
	</small>

	<div class="summary">
		{#each summary as { name, value, change, full, text, size } (name)}
			<section class="card">
				<h2>{name}</h2>
				{#if value === null}
					<p>Not enough yet</p>
				{:else}
					<p>
						<strong>{text(value)}</strong>
						<Change {change} text={size} />
					</p>
					<ProgressBar value={value / full} />
				{/if}
			</section>
		{/each}
	</div>

	<MoodReview {data} />

	{#if data.habits.length}
		<section class="card">
			<div class="head">
				<h2>Habits</h2>
				<small>One square per {partOf[data.view]}</small>
			</div>
			<ul>
				{#each data.habits as { id, name, value, change, byPart, bricks } (id)}
					<li>
						<h3>{name}</h3>
						{#if value === null}
							<p>Not enough yet</p>
						{:else}
							<p>
								<strong>{percent(value)}</strong>
								<Change {change} text={points} />
							</p>
							<div
								class="parts"
								role="img"
								aria-label={byPart
									.flatMap((share, i) =>
										data.parts[i].later
											? []
											: `${data.parts[i].label} ${share === null ? 'none' : percent(share)}`
									)
									.join(', ')}
							>
								{#each byPart as share, i (i)}
									<i
										class={{ none: share === null, later: data.parts[i].later }}
										style:--share={percent(share ?? 0)}
									></i>
								{/each}
							</div>
							<PartLabels parts={data.parts} />
						{/if}
						<small>
							{bricks.laid} of {bricks.needed} bricks{bricks.finished
								? `, ${bricks.finished} ${bricks.finished === 1 ? 'building' : 'buildings'} finished`
								: ''}
						</small>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<HabitAverages {data} />

	{#if data.budgets.length}<BudgetAverages {data} />{/if}

	{#if data.goals.length}
		<section class="card">
			<div class="head">
				<h2>Goals</h2>
				<small>The mark is an even pace</small>
			</div>
			{#each data.goals as goal (goal.id)}
				<TotalRow row={goal} {...goalStatus(goal)} />
			{/each}
		</section>
	{/if}

	<form
		method="POST"
		class="card change"
		{@attach enhance(
			() =>
				({ update }) =>
					update({ reset: false })
		)}
	>
		<label for="change">One change this week</label>
		<input id="change" name="change" maxlength="90" value={data.weeklyChange} />
		<button class="button">Save</button>
	</form>
</main>

<Toast message={form?.message} />

<style>
	.range {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 22px;
		align-items: center;
		justify-content: space-between;
	}

	.top {
		display: flex;
		gap: 10px;
		align-items: center;
	}

	.summary {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 20px;
	}

	.summary .card {
		padding: 18px 20px;
	}

	.summary h2,
	h3 {
		font: 600 16px/1.3 var(--body);
		overflow-wrap: anywhere;
	}

	p {
		display: flex;
		flex-wrap: wrap;
		gap: 0 8px;
		align-items: baseline;
		justify-content: space-between;
		margin: 4px 0 0;
	}

	strong {
		font: 400 32px/1.2 var(--head);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
		gap: 16px;
		margin: 16px 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 14px 16px;
		border-radius: 16px;
		background: var(--soft);
	}

	.parts {
		display: flex;
		gap: 3px;
		margin: 8px 0 6px;
	}

	.parts i {
		flex: 1;
		height: 22px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--accent) var(--share), var(--line));
	}

	/* The habit didn't exist yet, which isn't the same as not done. */
	.parts .none {
		border: 1px dashed var(--mute);
		background: none;
	}

	.parts .later {
		border: 0;
		background: color-mix(in srgb, var(--line) 45%, transparent);
	}

	.change {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 12px 16px;
		align-items: center;
	}

	.change label {
		margin: 0;
		font: 400 20px var(--head);
	}

	@media (max-width: 820px) {
		.change {
			grid-template-columns: minmax(0, 1fr);
		}

		.summary {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 12px;
		}

		.summary .card {
			padding: 14px 16px;
		}

		strong {
			font-size: 28px;
		}
	}
</style>
