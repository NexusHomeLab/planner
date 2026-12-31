<script lang="ts">
	import { enhance } from '$app/forms';
	import { keepFocus } from '#lib/keep-focus.ts';
	import RequestId from '#lib/RequestId.svelte';
	import { formatAmount, formatNear } from '#lib/format.ts';
	import { shareOf } from '#lib/tracker.ts';
	import ChangeField from './ChangeField.svelte';
	import type { PageData } from './$types';

	import MeasuredField from './MeasuredField.svelte';

	/** Changes the total of a goal with an amount or logs what was measured, and says how it compares. */
	let { goal, day }: { goal: PageData['goals'][number]; day: string } = $props();

	const amount = (value: number) => formatAmount(value, goal.unit);
	const left = $derived(Math.max(0, Math.round((goal.target - (goal.reached ?? 0)) * 100) / 100));
	const next = $derived(
		goal.milestones.find(({ amount }) => shareOf(goal, amount, goal.target) > goal.share)
	);

	const isMeasured = $derived(goal.reachedBy === 'number');
	const last = $derived(goal.measured.at(-1));
	const measuredToday = $derived(last?.day === day ? last.amount : undefined);

	function steady({ amount: pace, ahead }: { amount: number; ahead: number }): string {
		if (ahead === 0) return `${amount(pace)}, the same as so far`;
		return `${amount(pace)}, so ${amount(Math.abs(ahead))} ${ahead > 0 ? 'ahead' : 'behind'}`;
	}
</script>

<form
	method="POST"
	action="?/{isMeasured ? 'measure' : 'changeTotal'}"
	{@attach enhance(keepFocus())}
>
	<input type="hidden" name="day" value={day} />
	<input type="hidden" name="tracker" value={goal.id} />
	{#if isMeasured}
		<label for="change-{goal.id}">Measured today</label>
		<MeasuredField id="change-{goal.id}" unit={goal.unit} value={measuredToday} />
	{:else}
		<RequestId />
		<label for="change-{goal.id}">Check in today</label>
		<ChangeField id="change-{goal.id}" unit={goal.unit} describedby="how-{goal.id}" />
	{/if}
	<button
		class="button"
		aria-label="Save {isMeasured ? 'measurement' : 'check-in'} for {goal.name}"
	>
		Save
	</button>
	{#if !isMeasured}<small id="how-{goal.id}">
			{left ? `${amount(left)} to go. ` : ''}+200 adds, -50 takes out, and a number without a sign
			is the new total.
		</small>{/if}
</form>
<dl>
	{#if last}
		<div>
			<dt>7-day average</dt>
			<dd>
				{amount(last.average)}{last.day === day ? '' : ` on ${formatNear(last.day, day)}`}
			</dd>
		</div>
		<div>
			<dt>So far</dt>
			<dd>{Math.floor(goal.share * 100)}% of the way</dd>
		</div>
	{/if}
	{#if next}
		<div>
			<dt>Next milestone</dt>
			<dd>{amount(next.amount)}{next.day ? ` by ${formatNear(next.day, day)}` : ''}</dd>
		</div>
	{/if}
	{#if goal.steady}
		<div>
			<dt>Steady pace today</dt>
			<dd>{steady(goal.steady)}</dd>
		</div>
	{/if}
	{#if goal.highest > (goal.reached ?? 0)}
		<div>
			<dt>Highest so far</dt>
			<dd>{amount(goal.highest)}</dd>
		</div>
	{/if}
</dl>

<style>
	form,
	dl div {
		border-bottom: 1px solid var(--line);
	}

	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 80px;
		gap: 6px 8px;
		padding: 14px 0;
	}

	:is(label, small) {
		grid-column: 1 / -1;
	}

	label {
		margin: 0;
	}

	dd {
		font-weight: 600;
	}

	dl {
		margin: 0;
	}

	dl div {
		display: flex;
		gap: 12px;
		justify-content: space-between;
		padding: 13px 0;
	}

	dt {
		color: var(--mute);
	}

	dd {
		margin: 0;
		text-align: right;
	}
</style>
