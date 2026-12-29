<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatAmount, formatWeekday, goalStatus } from '#lib/format.ts';
	import Toast from '#lib/Toast.svelte';
	import HabitRow from './HabitRow.svelte';
	import MoodCard from './MoodCard.svelte';
	import TotalRow from './TotalRow.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isToday = $derived(data.day === data.today);
	const doneCount = $derived(data.habits.filter((habit) => habit.done).length);
	/** The habit that's least on track for its own target, of those still to do. */
	const focus = $derived(
		data.habits
			.filter((habit) => !habit.done && !(habit.weekly && habit.doneThisWeek >= habit.target))
			.sort((a, b) => a.onTrack - b.onTrack)
			.at(0)
	);

	type Budget = PageProps['data']['budgets'][number];

	function left({ value, target, unit }: Budget): string {
		// Rounding avoids the tiny errors of subtracting decimals.
		const amount = Math.round((target - value) * 100) / 100;
		return `${formatAmount(Math.abs(amount), unit)} ${amount < 0 ? 'over' : 'left'}`;
	}

	function spent({ value, target, unit, period }: Budget): string {
		const when = isToday ? (period === 'day' ? 'today' : `this ${period}`) : `that ${period}`;
		return `${formatAmount(value, unit)} of ${formatAmount(target, unit)} ${when}`;
	}
</script>

<svelte:head>
	<title>{isToday ? 'Today' : formatWeekday(data.day)} · Pillar</title>
</svelte:head>

<!-- A phone keeps pages open for days, so look again at what day it is. -->
<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'visible') void invalidateAll();
	}}
/>

<div class="sky">
	<div>
		<div class="date">
			{#if data.dayBefore}
				<a href={resolve(`/?day=${data.dayBefore}`)} class="arrow" aria-label="Previous day">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
				</a>
			{/if}
			<h1>{formatWeekday(data.day)}</h1>
			{#if data.dayAfter}
				<a
					href={data.dayAfter === data.today ? resolve('/') : resolve(`/?day=${data.dayAfter}`)}
					class="arrow"
					aria-label="Next day"
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
				</a>
			{/if}
		</div>
		{#if data.habits.length}
			<p>{doneCount} of {data.habits.length} habits done.</p>
		{/if}
		<a href={resolve(`/progress?day=${data.day}#month`)} class="pill">Pick a day</a>
	</div>
</div>

<main class="page">
	{#if data.weeklyChange}
		<p class="notice"><b>{isToday ? 'This week' : 'That week'}:</b> {data.weeklyChange}</p>
	{/if}

	<!-- Each column fills up by itself. On a phone they're one, in the order of `order` below. -->
	<div class={['columns', { both: data.habits.length || data.budgets.length }]}>
		{#if data.habits.length || data.budgets.length}
			<div>
				{#if data.habits.length}
					<section class="card habits">
						<h2>{isToday ? 'Today’s focus' : 'Habits'}</h2>
						{#if isToday && focus}
							<div class="first">
								<div>
									<h3>Start with: {focus.name}</h3>
									<small>Least on track over the last 4 weeks.</small>
								</div>
								<!-- One with an amount is logged in its own row, so a guess never replaces a real number. -->
								{#if !focus.hasAmount}
									<form method="POST" action="?/set&day={data.day}" {@attach enhance()}>
										<input type="hidden" name="tracker" value={focus.id} />
										<input type="hidden" name="amount" value="1" />
										<button class="button">Mark done</button>
									</form>
								{/if}
							</div>
						{/if}
						<!-- The day is in the key, so a number typed on one day doesn't move to another. -->
						{#each data.habits as habit (`${data.day} ${habit.id}`)}
							<HabitRow {habit} day={data.day} />
						{/each}
					</section>
				{/if}
				{#if data.budgets.length}
					<section class="card budgets">
						<div class="head">
							<h2>Budgets</h2>
							<small>The mark is an even pace</small>
						</div>
						{#each data.budgets as budget (`${data.day} ${budget.id}`)}
							<TotalRow
								row={budget}
								day={data.day}
								oneDay={budget.period !== 'day'}
								headline={left(budget)}
								detail={spent(budget)}
								over={budget.value > budget.target}
							/>
						{/each}
					</section>
				{/if}
			</div>
		{/if}
		<div>
			{#key data.day}<MoodCard {data} />{/key}
			{#if data.goals.length}
				<section class="card goals">
					<div class="head">
						<h2>Goals</h2>
						<small>The mark is an even pace</small>
					</div>
					{#each data.goals as goal (`${data.day} ${goal.id}`)}
						<TotalRow row={goal} day={data.day} oneDay {...goalStatus(goal, isToday)} />
					{/each}
				</section>
			{/if}
		</div>
	</div>

	{#if !data.habits.length && !data.budgets.length && !data.goals.length}
		<p class="card">
			Nothing to log {isToday ? 'yet' : 'on this day'}.
			<a href={resolve('/trackers')}>Set up your trackers</a>
		</p>
	{/if}
</main>

<Toast message={form?.message}>
	{#if form && 'undo' in form && form.undo}
		<form method="POST" action="?/undo&day={form.undo.day}" {@attach enhance()}>
			<input type="hidden" name="tracker" value={form.undo.trackerId} />
			<input type="hidden" name="before" value={form.undo.before ?? ''} />
			<input type="hidden" name="after" value={form.undo.after ?? ''} />
			<button class="quiet">Undo</button>
		</form>
	{:else if form && 'undoStep' in form && form.undoStep}
		<form method="POST" action="?/reopenStep&day={form.undoStep.day}" {@attach enhance()}>
			<input type="hidden" name="step" value={form.undoStep.stepId} />
			<button class="quiet">Undo</button>
		</form>
	{/if}
</Toast>

<style>
	.sky {
		padding: 30px 20px;
		background: linear-gradient(var(--sky-top), var(--sky-middle) 55%, var(--sky-bottom));
	}

	.sky > div {
		display: grid;
		gap: 12px;
		justify-items: start;
		max-width: 1120px;
		margin: auto;
	}

	h1 {
		font-size: clamp(28px, 5vw, 52px);
	}

	.sky p {
		margin: 0;
		font-size: 18px;
	}

	.date {
		display: flex;
		gap: 12px;
		align-items: center;
	}

	.date .arrow {
		flex: none;
	}

	.first {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		margin: 4px 0 8px;
		padding: 16px;
		border-radius: 18px;
		background: var(--soft);
		overflow-wrap: anywhere;
	}

	/*
	 * A phone shows the mood between habits and budgets. The keyboard and screen readers go through the cards as on a wide
	 * screen: there's no order of the HTML that fits both.
	 */
	.columns {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.columns > div {
		display: contents;
	}

	.budgets {
		order: 1;
	}

	.goals {
		order: 2;
	}

	@media (min-width: 860px) {
		.columns {
			display: grid;
			grid-template-columns: minmax(0, 620px);
			align-items: start;
		}

		.both {
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		}

		.columns > div {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 20px;
		}
	}

	section > h2 {
		margin-bottom: 12px;
	}

	h3 {
		font-size: 19px;
	}
</style>
