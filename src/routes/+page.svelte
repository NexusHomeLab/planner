<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatAmount, formatWeekday, goalStatus } from '#lib/format.ts';
	import Steps from '#lib/Steps.svelte';
	import Temple from '#lib/Temple.svelte';
	import Toast from '#lib/Toast.svelte';
	import HabitRow from './HabitRow.svelte';
	import MoodCard from './MoodCard.svelte';
	import TotalRow from './TotalRow.svelte';
	import { mostInUse } from '#lib/tracker.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isToday = $derived(data.day === data.today);
	/** Keeps a past day in the address after saving. Today isn't in it, or it would still be there tomorrow. */
	const keepDay = $derived(isToday ? '' : `&day=${data.day}`);
	/** The pillars of the temple. A weekly habit fills up with its days of the week. */
	const pillars = $derived(
		data.habits.map(({ id, name, weekly, hasAmount, target, amount, done, doneThisWeek }) => {
			const value = weekly ? doneThisWeek : (amount ?? 0);
			const numbers = `${formatAmount(value, '')} of ${formatAmount(target, '')}`;
			let text = 'Not logged';
			if (weekly) text = `${numbers} ${isToday ? 'this' : 'that'} week`;
			else if (amount !== null) text = hasAmount ? numbers : done ? 'Done' : 'Not done';
			return {
				id,
				name,
				text,
				share: value / target,
				done: value >= target,
				target: `log-${id}`
			};
		})
	);
	const doneCount = $derived(pillars.filter(({ done }) => done).length);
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

<div class="porphyry top">
	<div class="inside">
		<div>
			<h1>{formatWeekday(data.day)}</h1>
			{#if data.habits.length}
				<p>
					{doneCount} of {pillars.length}
					{pillars.length === 1 ? 'habit is' : 'habits are'} done
				</p>
			{/if}
		</div>
		<div class="days">
			{#if data.dayBefore}
				<a href={resolve(`/?day=${data.dayBefore}`)} class="arrow" aria-label="Previous day">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
				</a>
			{/if}
			<a href={resolve(`/progress?day=${data.day}#month`)} class="pick">
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4" />
				</svg>
				Pick a day
			</a>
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
	</div>
	<!-- Another day is another temple, so nothing moves when going there. -->
	{#key data.day}
		<Temple
			pillars={pillars.slice(0, mostInUse.at_least)}
			finished={pillars.length > 0 && doneCount === pillars.length}
		>
			{#snippet empty()}
				{#if isToday}
					<a href={resolve('/trackers?kind=habit')} class="add">Add your first habit</a>
				{/if}
			{/snippet}
		</Temple>
	{/key}
</div>
<Steps />

<main class="page">
	<h2>{isToday ? 'Today’s numbers' : 'Numbers of the day'}</h2>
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
							row={budget}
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
			{#if data.goals.length}
				<section>
					<div class="head">
						<h3>Goals</h3>
						<small>The mark is an even pace</small>
					</div>
					{#each data.goals as goal (`${data.day} ${goal.id}`)}
						<TotalRow row={goal} day={data.day} {keepDay} oneDay {...goalStatus(goal, isToday)} />
					{/each}
				</section>
			{/if}
			{#if !data.habits.length && !data.budgets.length && !data.goals.length}
				<p>
					Nothing to log {isToday ? 'yet' : 'on this day'}.
					<a href={resolve('/trackers')}>Set up your trackers</a>
				</p>
			{/if}
		</div>
		{#key data.day}<MoodCard {data} {keepDay} />{/key}
	</div>
</main>

<Toast message={form?.message}>
	{#if form && 'undo' in form && form.undo}
		<form method="POST" action="?/undo{keepDay}" {@attach enhance()}>
			<input type="hidden" name="day" value={form.undo.day} />
			<input type="hidden" name="tracker" value={form.undo.trackerId} />
			<input type="hidden" name="before" value={form.undo.before ?? ''} />
			<input type="hidden" name="after" value={form.undo.after ?? ''} />
			<button class="quiet">Undo</button>
		</form>
	{:else if form && 'undoStep' in form && form.undoStep}
		<form method="POST" action="?/reopenStep{keepDay}" {@attach enhance()}>
			<input type="hidden" name="day" value={form.undoStep.day} />
			<input type="hidden" name="step" value={form.undoStep.stepId} />
			<button class="quiet">Undo</button>
		</form>
	{/if}
</Toast>

<style>
	.top {
		background: linear-gradient(var(--porphyry-top), var(--porphyry-bottom));
	}

	.inside {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		align-items: end;
		justify-content: space-between;
		max-width: 1120px;
		margin: auto;
		padding: 18px 28px 0;
	}

	h1 {
		font-size: clamp(34px, 4.2vw, 50px);
	}

	.top p {
		margin: 8px 0 0;
		font-size: 17px;
	}

	.days {
		display: flex;
		align-items: center;
	}

	.pick {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 44px;
		padding: 0 12px;
		border-radius: var(--radius);
		color: inherit;
		font-weight: 550;
		text-decoration: none;
	}

	.pick:hover {
		background: var(--soft);
	}

	.pick svg {
		width: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
	}

	@media (max-width: 820px) {
		.inside {
			padding: 4px 20px 8px;
		}

		.days {
			margin-left: -10px;
		}
	}

	.add {
		display: inline-grid;
		min-height: 44px;
		align-items: center;
		color: inherit;
		font-weight: 600;
		text-underline-offset: 4px;
	}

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

	h2 {
		font-size: 32px;
	}

	h3 {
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

	.columns p {
		margin: 0;
	}

	@media (min-width: 821px) {
		.columns {
			grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
		}
	}

	@media (max-width: 820px) {
		h2 {
			font-size: 28px;
		}
	}
</style>
