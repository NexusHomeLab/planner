<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { addDays } from '#lib/day.ts';
	import { formatAmount, formatTime, formatWeekday } from '#lib/format.ts';
	import Toast from '#lib/Toast.svelte';
	import HabitRow from './HabitRow.svelte';
	import MoodCard from './MoodCard.svelte';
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
	type Goal = PageProps['data']['goals'][number];

	function left({ value, target, unit }: Budget): string {
		// Rounding avoids the tiny errors of subtracting decimals.
		const amount = Math.round((target - value) * 100) / 100;
		return `${formatAmount(Math.abs(amount), unit)} ${amount < 0 ? 'over' : 'left'}`;
	}

	function spent({ value, target, unit, period }: Budget): string {
		const when = isToday ? (period === 'day' ? 'today' : `this ${period}`) : `that ${period}`;
		return `${formatAmount(value, unit)} of ${formatAmount(target, unit)} ${when}`;
	}

	function reached({ value, target, unit, steps, daysLeft }: Goal): string {
		const amounts = steps
			? `${value} of ${target} ${target === 1 ? 'step' : 'steps'}`
			: `${formatAmount(value, unit === '$' ? unit : '')} of ${formatAmount(target, unit)}`;
		if (daysLeft === null) return amounts;
		const days = `${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'day' : 'days'}`;
		if (daysLeft === 0) return `${amounts}, due ${isToday ? 'today' : 'that day'}`;
		return `${amounts}, ${daysLeft > 0 ? `${days} left` : `due ${days} ago`}`;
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
	{#if data.events.length}
		<section class="card">
			<h2>{isToday ? 'Coming up' : 'Events'}</h2>
			{#each data.events as { id, time, title } (id)}
				<p class="event">
					{#if time}<b>{formatTime(time)}</b>{/if}
					{title}
				</p>
			{/each}
		</section>
	{/if}

	<div class="pair">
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
		{#key data.day}<MoodCard {data} />{/key}
	</div>

	{#if data.budgets.length || data.goals.length}
		<div class="pair">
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
			{#if data.goals.length}
				<section class="card">
					<div class="head">
						<h2>Goals</h2>
						<small>The mark is an even pace</small>
					</div>
					{#each data.goals as goal (goal.id)}
						<TotalRow
							row={goal}
							day={data.day}
							headline="{Math.min(100, Math.floor((goal.value / goal.target) * 100))}%"
							detail={reached(goal)}
						/>
					{/each}
				</section>
			{/if}
		</div>
	{/if}

	{#if data.totals.length}
		<details class="card">
			<summary>Correct a total</summary>
			<form method="POST" action="?/set&day={data.day}" class="fields" {@attach enhance()}>
				<div class="wide">
					<label for="tracker">Tracker</label>
					<select id="tracker" name="tracker">
						{#each data.totals as { id, name, logged } (id)}
							<option value={id}>{name} ({logged ?? 'nothing logged'})</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="amount">Total for the day</label>
					<input id="amount" name="amount" type="number" inputmode="decimal" min="0" step="any" />
				</div>
				<button class="button">Save</button>
				<small class="wide">Leave it empty to remove what was logged.</small>
			</form>
		</details>
	{/if}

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

	.event {
		margin: 0;
		overflow-wrap: anywhere;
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

	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
		gap: 20px;
	}

	section > h2 {
		margin-bottom: 12px;
	}

	h3 {
		font-size: 19px;
	}
</style>
