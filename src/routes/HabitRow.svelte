<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAmount } from '#lib/format.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import EditLink from './EditLink.svelte';
	import LogRow from './LogRow.svelte';
	import TotalField from './TotalField.svelte';
	import type { PageData } from './$types';

	/** A habit that's done or not takes one tap. One with an amount has a field for the day's total. */
	interface Props {
		habit: PageData['habits'][number];
		day: string;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay: string;
	}
	let { habit, day, keepDay }: Props = $props();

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
			<small class={{ met: habit.done }}>{status}</small>
			{#if habit.source}<small>{habit.source}</small>{/if}
		</div>
		<EditLink id={habit.id} name={habit.name} />
		{#snippet control()}
			{#if habit.hasAmount}
				<TotalField
					id={habit.id}
					name={habit.name}
					unit={habit.unit}
					amount={habit.amount}
					{day}
					{keepDay}
				/>
			{:else}
				<form method="POST" action="?/set{keepDay}" {@attach enhance(keepFocus())}>
					<input type="hidden" name="day" value={day} />
					<input type="hidden" name="tracker" value={habit.id} />
					<input type="hidden" name="amount" value={habit.done ? '' : 1} />
					<button
						id="log-{habit.id}"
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
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}

	b {
		font-size: 17px;
		font-weight: 600;
	}

	.met {
		color: var(--good);
		font-weight: 600;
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
		border-color: transparent;
		background: var(--good-soft);
	}

	svg {
		width: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
