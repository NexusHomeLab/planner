<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { partOf } from '#lib/review.ts';
	import Arrow from '#lib/Arrow.svelte';
	import ProgressBar from '#lib/ProgressBar.svelte';
	import { addDays } from '#lib/day.ts';
	import { formatPeriod, goalStatus } from '#lib/format.ts';
	import BudgetAverages from './BudgetAverages.svelte';
	import Change from './Change.svelte';
	import Feelings from './Feelings.svelte';
	import HabitAverages from './HabitAverages.svelte';
	import MoodReview from './MoodReview.svelte';
	import PartLabels from './PartLabels.svelte';
	import TotalRow from '../TotalRow.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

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

	// The numbers above the calendar can take more or fewer lines for another period. What was clicked stays where it is.
	onNavigate((navigation) => {
		if (navigation.type !== 'link' || navigation.to?.url.pathname !== resolve('/progress')) return;
		const clicked = navigation.event.target as Element;
		const { top } = clicked.getBoundingClientRect();
		return () => {
			if (clicked.isConnected) scrollBy(0, clicked.getBoundingClientRect().top - top);
		};
	});
</script>

<svelte:head>
	<title>Progress · Pillar</title>
</svelte:head>

<main class="page">
	<h1>Progress</h1>
	<div class="range">
		<div class="top">
			<Arrow to="previous" href={link(addDays(data.span.first, -1))} label="Previous {data.view}" />
			<Arrow to="next" href={data.nextDay && link(data.nextDay)} label="Next {data.view}" />
			<h2>{formatPeriod(data.span.first, data.span.last, data.view)}</h2>
		</div>
		<div class="segments" role="group" aria-label="Show a">
			{#each ['week', 'month', 'year'] as view (view)}
				<a
					href={resolve(`/progress?by=${view}&day=${data.day}`)}
					aria-current={data.view === view ? 'true' : undefined}
					data-sveltekit-reset="false"
				>
					{view[0].toUpperCase() + view.slice(1)}
				</a>
			{/each}
		</div>
	</div>
	<small>
		{data.span.until < data.span.last
			? 'So far, compared with the same days before.'
			: `Compared with the ${data.view} before.`}
	</small>

	<div class="summary">
		{#each summary as { name, value, change, full, text, size } (name)}
			<section>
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
	{#if data.feelings.length}<Feelings {data} />{/if}

	{#if data.habits.length}
		<section>
			<div class="head">
				<h2>Habits</h2>
				<small>One square per {partOf[data.view]}</small>
			</div>
			<ul>
				{#each data.habits as { id, name, value, change, byPart, daysDone } (id)}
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
							Done on {daysDone}
							{daysDone === 1 ? 'day' : 'days'} since it started
						</small>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<HabitAverages {data} />

	{#if data.budgets.length}<BudgetAverages {data} />{/if}

	{#if data.goals.length}
		<section>
			<div class="head">
				<h2>Goals</h2>
				<small>The mark is an even pace</small>
			</div>
			{#each data.goals as goal (goal.id)}
				<TotalRow row={goal} {...goalStatus(goal, data.today)} />
			{/each}
		</section>
	{/if}
</main>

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
		/* As high without a number, so what's below keeps its place. */
		grid-auto-rows: minmax(88px, auto);
		gap: 20px 36px;
		margin-top: 12px;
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
		gap: 0 36px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}

	.parts {
		display: flex;
		gap: 3px;
		margin: 8px 0 6px;
	}

	.parts i {
		flex: 1;
		height: 22px;
		background: color-mix(in srgb, var(--bar) var(--share), var(--line));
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

	@media (max-width: 820px) {
		/* Room for two lines, for the same reason. */
		.top {
			min-height: 60px;
		}

		.summary {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-auto-rows: minmax(84px, auto);
			gap: 24px;
		}

		strong {
			font-size: 28px;
		}
	}
</style>
