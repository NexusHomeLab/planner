<script lang="ts">
	import { enhance } from '$app/forms';
	import { keepFocus } from '#lib/keep-focus.ts';
	import { formatAmount, formatNear } from '#lib/format.ts';
	import type { PageData } from './$types';

	/** What there is of a goal with an amount, to replace, and how that compares. */
	let { goal, day }: { goal: PageData['goals'][number]; day: string } = $props();

	const amount = (value: number) => formatAmount(value, goal.unit);
	// Bound, because a plain value would erase what's typed once anything else here changes.
	let typed: number | null = $derived(goal.reached);
	/** Until there's something to save, the button is quiet. */
	const changed = $derived(typed !== goal.reached);
	const left = $derived(Math.max(0, Math.round((goal.target - goal.reached) * 100) / 100));
	const next = $derived(goal.milestones.find((mark) => mark.amount > goal.reached));

	function steady({ amount: pace, ahead }: { amount: number; ahead: number }): string {
		if (ahead === 0) return `${amount(pace)}, the same as so far`;
		return `${amount(pace)}, so ${amount(Math.abs(ahead))} ${ahead > 0 ? 'ahead' : 'behind'}`;
	}
</script>

<!-- Not reset after saving: the field goes on showing the total. -->
<form method="POST" action="?/setTotal" {@attach enhance(keepFocus({ reset: false }))}>
	<input type="hidden" name="day" value={day} />
	<input type="hidden" name="tracker" value={goal.id} />
	<div>
		<b>Total so far</b>
		<small>{left ? `${amount(left)} to go` : 'Reached'}</small>
	</div>
	<label class="field">
		{#if goal.unit === '$'}<span aria-hidden="true">$</span>{/if}
		<input
			name="amount"
			type="number"
			inputmode="decimal"
			min="0"
			step="any"
			required
			aria-label="Total so far for {goal.name}"
			bind:value={typed}
		/>
		{#if goal.unit && goal.unit !== '$'}<span aria-hidden="true">{goal.unit}</span>{/if}
	</label>
	<button class={changed ? 'button' : 'pill'} aria-label="Save total for {goal.name}">Save</button>
</form>
<dl>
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
	{#if goal.highest > goal.reached}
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
		grid-template-columns: minmax(0, 1fr) 120px 68px;
		gap: 8px;
		align-items: center;
		padding: 10px 0;
	}

	b,
	dd {
		font-weight: 600;
	}

	small {
		display: block;
	}

	button {
		padding: 0;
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

	@media (max-width: 820px) {
		form {
			grid-template-columns: minmax(0, 1fr) 84px;
		}

		form > div {
			grid-column: 1 / -1;
		}
	}
</style>
