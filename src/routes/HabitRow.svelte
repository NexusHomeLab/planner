<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAmount } from '#lib/format.ts';
	import { dayAction } from './day-action.ts';
	import EditLink from './EditLink.svelte';
	import LogRow from './LogRow.svelte';
	import TotalField from './TotalField.svelte';
	import type { PageData } from './$types';

	/** A habit that's done or not takes one tap. One with an amount has a field for the day's total. */
	let {
		habit,
		day,
		viewDay
	}: { habit: PageData['habits'][number]; day: string; viewDay?: string } = $props();

	const status = $derived.by(() => {
		if (habit.weekly) return `${habit.doneThisWeek} of ${habit.target} days this week`;
		if (!habit.hasAmount) return habit.done ? 'Done' : 'Not yet';
		const target = formatAmount(habit.target, habit.unit);
		if (habit.amount === null) return `At least ${target}`;
		const unit = habit.unit === '$' || habit.unit === 'min' ? habit.unit : '';
		return `${formatAmount(habit.amount, unit)} of ${target}${habit.done ? ', done' : ''}`;
	});
</script>

<div class="habit">
	<LogRow>
		<div>
			<b>{habit.name}</b>
			<small>{status}</small>
		</div>
		<EditLink id={habit.id} name={habit.name} />
		{#snippet control()}
			{#if habit.hasAmount}
				<TotalField id={habit.id} name={habit.name} amount={habit.amount} {day} {viewDay} />
			{:else}
				<form method="POST" action={dayAction('set', viewDay)} {@attach enhance()}>
					<input type="hidden" name="day" value={day} />
					<input type="hidden" name="tracker" value={habit.id} />
					<input type="hidden" name="amount" value={habit.done ? '' : 1} />
					<button
						class={['pill', { done: habit.done }]}
						aria-pressed={habit.done}
						aria-label="{habit.done ? 'Done' : 'Mark done'}: {habit.name}"
					>
						{#if habit.done}
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19.5 7" /></svg>
							Done
						{:else}
							Mark done
						{/if}
					</button>
				</form>
			{/if}
		{/snippet}
	</LogRow>
</div>

<style>
	.habit {
		padding: 10px 0;
		border-top: 1px solid var(--line);
	}

	small {
		display: block;
	}

	button {
		display: flex;
		gap: 8px;
		align-items: center;
		justify-content: center;
		width: 100%;
		touch-action: manipulation;
	}

	.done {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}

	svg {
		width: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
