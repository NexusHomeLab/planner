<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { addDays } from '#lib/day.ts';
	import { formatAmount, formatWeekday } from '#lib/format.ts';
	import Toast from '#lib/Toast.svelte';
	import HabitRow from './HabitRow.svelte';
	import TotalRow from './TotalRow.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isToday = $derived(data.day === data.today);
	const doneCount = $derived(data.habits.filter((habit) => habit.done).length);
	/** The habit done least often so far, of those still to do. */
	const focus = $derived(
		data.habits
			.filter((habit) => !habit.done && !(habit.weekly && habit.doneThisWeek >= habit.target))
			.sort((a, b) => a.doneEver - b.doneEver)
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
	<title>{isToday ? 'Today' : formatWeekday(data.day)} · Our days</title>
</svelte:head>

<!-- A phone keeps pages open for days, so look again at what day it is. -->
<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'visible') void invalidateAll();
	}}
/>

<div class="sky">
	<div>
		<h1>{formatWeekday(data.day)}</h1>
		{#if data.habits.length}
			<p>{doneCount} of {data.habits.length} habits done.</p>
		{/if}
		{#if isToday}
			<a href={resolve(`/?day=${addDays(data.today, -1)}`)}>Open yesterday</a>
		{:else}
			<a href={resolve('/')}>Back to today</a>
		{/if}
	</div>
</div>

<main class="page">
	{#if data.habits.length}
		<section class="card">
			<h2>{isToday ? 'Today’s focus' : 'Habits'}</h2>
			{#if isToday && focus}
				<form method="POST" action="?/set&day={data.day}" class="first" {@attach enhance()}>
					<div>
						<h3>Start with: {focus.name}</h3>
						<small>Done least often so far.</small>
					</div>
					<input type="hidden" name="tracker" value={focus.id} />
					<input type="hidden" name="amount" value={focus.weekly ? 1 : focus.target} />
					<button class="button">Mark done</button>
				</form>
			{/if}
			{#each data.habits as habit (habit.id)}
				<HabitRow {habit} day={data.day} />
			{/each}
		</section>
	{/if}

	{#if data.budgets.length}
		<section class="card">
			<div class="head">
				<h2>Budgets</h2>
				<small>The mark is an even pace</small>
			</div>
			{#each data.budgets as budget (budget.id)}
				<TotalRow
					row={budget}
					day={data.day}
					headline={left(budget)}
					detail={spent(budget)}
					over={budget.value > budget.target}
				/>
			{/each}
		</section>
	{/if}

	{#if !data.habits.length && !data.budgets.length}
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
	{/if}
</Toast>

<style>
	.sky {
		padding: 30px 20px;
		background: linear-gradient(var(--sky-top), var(--sky-middle) 55%, var(--sky-bottom));
	}

	.sky > div {
		max-width: 1120px;
		margin: auto;
	}

	h1 {
		font-size: clamp(28px, 5vw, 52px);
	}

	.sky p {
		margin: 8px 0 0;
		font-size: 18px;
	}

	.sky a {
		display: inline-block;
		padding: 10px 0;
		color: inherit;
		font-weight: 600;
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

	section > h2 {
		margin-bottom: 12px;
	}

	h3 {
		font-size: 19px;
	}
</style>
