<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import ProgressBar from '#lib/ProgressBar.svelte';
	import Toast from '#lib/Toast.svelte';
	import { goalStatus } from '#lib/format.ts';
	import BudgetAverages from './BudgetAverages.svelte';
	import Change from './Change.svelte';
	import MoodReview from './MoodReview.svelte';
	import TotalRow from '../TotalRow.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const percent = (share: number) => `${Math.round(share * 100)}%`;
	const points = (share: number) => `${Math.round(share * 100)} pts`;
	const oneDecimal = (value: number) => value.toFixed(1);

	const summary = $derived([
		{ name: 'Habits done', ...data.summary.habits, full: 1, text: percent, size: points },
		{ name: 'Weeks in budget', ...data.summary.budgets, full: 1, text: percent, size: points },
		{ name: 'Average mood', ...data.summary.mood, full: 5, text: oneDecimal, size: oneDecimal },
		{ name: 'Days checked in', ...data.summary.checkedIn, full: 1, text: percent, size: points }
	]);
</script>

<svelte:head>
	<title>Progress · Our days</title>
</svelte:head>

<main class="page">
	<h1>Progress</h1>
	<div class="range">
		<small>
			Full weeks only, up to last Sunday. Arrows compare with the {data.count} weeks before.
		</small>
		<div class="segments" role="group" aria-label="Range">
			{#each [4, 12] as count (count)}
				<a
					href={resolve(`/progress?weeks=${count}&per=${data.per}`)}
					aria-current={data.count === count ? 'true' : undefined}
					data-sveltekit-noscroll
				>
					Last {count} weeks
				</a>
			{/each}
		</div>
	</div>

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

	{#if data.habits.length}
		<section class="card">
			<div class="head">
				<h2>Habits</h2>
				<small>One square per week</small>
			</div>
			<ul>
				{#each data.habits as { id, name, value, change, byWeek, bricks } (id)}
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
								class="weeks"
								role="img"
								aria-label="By week: {byWeek
									.map((share) => (share === null ? 'none' : percent(share)))
									.join(', ')}"
							>
								{#each byWeek as share, i (i)}
									<i class={{ none: share === null }} style:--share={percent(share ?? 0)}></i>
								{/each}
							</div>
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

	{#if data.budgets.length}<BudgetAverages {data} />{/if}

	<MoodReview {data} />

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

	.weeks {
		display: flex;
		gap: 3px;
		margin: 8px 0 6px;
	}

	.weeks i {
		flex: 1;
		height: 22px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--accent) var(--share), var(--line));
	}

	/* The habit didn't exist yet, which isn't the same as not done. */
	.weeks .none {
		border: 1px dashed var(--mute);
		background: none;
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
