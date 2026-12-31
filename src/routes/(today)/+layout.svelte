<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { formatAmount, formatWeekday } from '#lib/format.ts';
	import Toast from '#lib/Toast.svelte';
	import Backlog from '../Backlog.svelte';
	import HabitRow from '../HabitRow.svelte';
	import HabitsTop from '../HabitsTop.svelte';
	import MoodCard from '../MoodCard.svelte';
	import Suggestions from '../Suggestions.svelte';
	import TodoList from '../TodoList.svelte';
	import TotalRow from '../TotalRow.svelte';
	import UndoEntry from '../UndoEntry.svelte';
	import UndoStep from '../UndoStep.svelte';
	import Yesterday from '../Yesterday.svelte';
	import type { ActionData, LayoutProps } from './$types';

	/** Today, also below a habit that's open. */
	let { data, children }: LayoutProps = $props();

	/** The habit that's open. */
	const open = $derived(page.params.id ? Number(page.params.id) : undefined);
	const form = $derived(open ? null : (page.form as ActionData));

	const isToday = $derived(data.day === data.today);
	/** Keeps a past day in the address after saving. Today isn't in it, or it would still be there tomorrow. */
	const keepDay = $derived(isToday ? '' : `&day=${data.day}`);
	/** The habit that's least on track for its own target, of those still to do. */
	const focus = $derived(
		data.habits
			.filter((habit) => !habit.done && !(habit.weekly && habit.doneThisWeek >= habit.target))
			.sort((a, b) => a.onTrack - b.onTrack)
			.at(0)
	);

	type Budget = LayoutProps['data']['budgets'][number];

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
	{#if !open}<title>{isToday ? 'Today' : formatWeekday(data.day)} · Pillar</title>{/if}
</svelte:head>

<!-- A phone keeps pages open for days, so look again at what day it is. -->
<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'visible') void invalidateAll();
	}}
/>

<HabitsTop
	{data}
	{open}
	missing={data.yesterday
		? data.yesterday.trackers.length + Number(data.yesterday.isMoodMissing)
		: 0}
/>

<main class="page">
	{#if isToday || data.todos.length}
		<!-- On a phone the suggestions are between the list and the backlog, and otherwise next to both. -->
		<div class="columns plan">
			<TodoList todos={data.todos} day={data.day} {isToday} {keepDay} />
			{#if data.suggestions.length}
				<div class="aside">
					<Suggestions suggestions={data.suggestions} timeZone={data.timeZone} />
				</div>
			{/if}
			{#if isToday}<Backlog todos={data.backlog} today={data.today} />{/if}
		</div>
	{/if}
	<h2 id="numbers" tabindex="-1">{isToday ? 'Today’s numbers' : 'Numbers of the day'}</h2>
	<!-- Each column fills up by itself. On a phone they're one, in this order. -->
	<div class="columns">
		<div>
			{#if data.habits.length}
				<section>
					<h3>Habits</h3>
					{#if isToday && focus}
						<div class="first">
							<div>
								<h4>Start with: {focus.name}</h4>
								<small>Least on track over the last 4 weeks.</small>
							</div>
							<!-- One with an amount is logged in its own row, so a guess never replaces a real number. -->
							{#if !focus.hasAmount}
								<form method="POST" action="?/set{keepDay}" {@attach enhance()}>
									<input type="hidden" name="day" value={data.day} />
									<input type="hidden" name="tracker" value={focus.id} />
									<input type="hidden" name="amount" value="1" />
									<button class="button">Mark done</button>
								</form>
							{/if}
						</div>
					{/if}
					<!-- The day is in the key, so a number typed on one day doesn't move to another. -->
					{#each data.habits as habit (`${data.day} ${habit.id}`)}
						<HabitRow {habit} day={data.day} {keepDay} />
					{/each}
				</section>
			{/if}
			{#if data.budgets.length}
				<section>
					<div class="head">
						<h3>Budgets</h3>
						<small>The mark is an even pace</small>
					</div>
					{#each data.budgets as budget (`${data.day} ${budget.id}`)}
						<TotalRow
							row={{ ...budget, share: budget.value / budget.target }}
							day={data.day}
							{keepDay}
							oneDay={budget.period !== 'day'}
							headline={left(budget)}
							detail={spent(budget)}
							over={budget.value > budget.target}
						/>
					{/each}
				</section>
			{/if}
			{#if !data.habits.length && !data.budgets.length}
				<p>
					Nothing to log {isToday ? 'yet' : 'on this day'}.
					<a href={resolve('/trackers')}>Set up your trackers</a>
				</p>
			{/if}
		</div>
		{#key data.day}<MoodCard {data} {keepDay} />{/key}
	</div>
	{#if data.yesterday}<Yesterday yesterday={data.yesterday} />{/if}
</main>

<Toast message={form?.message}>
	{#if form && 'undo' in form && form.undo}
		<UndoEntry change={form.undo} {keepDay} />
	{:else if form && 'undoStep' in form && form.undoStep}
		<UndoStep step={form.undoStep} {keepDay} />
	{/if}
</Toast>

{@render children()}

<style>
	.first {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	main :global(h2) {
		font-size: 32px;
	}

	main :global(h3) {
		font-size: 23px;
	}

	h4 {
		margin: 0;
		font-size: 17px;
		font-weight: 600;
		line-height: 1.45;
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 44px 56px;
		align-items: start;
	}

	.columns > div {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 40px;
	}

	.plan {
		row-gap: 40px;
	}

	/* Between the to-dos and the numbers. */
	.columns + h2 {
		margin-top: 32px;
	}

	.columns p {
		margin: 0;
	}

	@media (min-width: 821px) {
		.columns {
			grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
		}

		/* The second row takes what's left, so the backlog stays right below the list. */
		.plan {
			grid-template-rows: auto 1fr;
		}

		.plan > :global(*) {
			grid-column: 1;
		}

		.plan > .aside {
			grid-row: 1 / span 2;
			grid-column: 2;
		}
	}

	@media (max-width: 820px) {
		main :global(h2) {
			font-size: 28px;
		}
	}
</style>
