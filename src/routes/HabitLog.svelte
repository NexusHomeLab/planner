<script lang="ts">
	import { enhance } from '$app/forms';
	import type { HabitOnDay } from '#lib/habit.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import TotalField from './TotalField.svelte';

	/** Logs a habit: one tap if it's done or not, and otherwise a field for the day's total. */
	interface Props {
		habit: HabitOnDay;
		day: string;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay: string;
	}
	let { habit, day, keepDay }: Props = $props();
</script>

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

<style>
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
