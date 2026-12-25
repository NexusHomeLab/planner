<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAmount } from '#lib/format.ts';
	import EditLink from './EditLink.svelte';
	import type { PageData } from './$types';

	/** One tap logs the habit, and another clears it. Small targets, such as 8 glasses, go up by one. */
	let { habit, day }: { habit: PageData['habits'][number]; day: string } = $props();

	const byOne = $derived(!habit.weekly && habit.target < 10);
	const status = $derived.by(() => {
		if (habit.weekly) return `${habit.doneThisWeek} of ${habit.target} days this week`;
		if (habit.done) return 'Done';
		if (habit.target === 1 && !habit.unit) return 'Not yet';
		const target = formatAmount(habit.target, habit.unit);
		return habit.amount > 0 || byOne ? `${formatAmount(habit.amount, '')} of ${target}` : target;
	});
</script>

<div class="row">
	<form
		method="POST"
		action="?/{byOne && !habit.done ? 'add' : 'set'}&day={day}"
		{@attach enhance()}
	>
		<input type="hidden" name="tracker" value={habit.id} />
		<input
			type="hidden"
			name="amount"
			value={habit.done ? '' : byOne || habit.weekly ? 1 : habit.target}
		/>
		<button aria-pressed={habit.done}>
			<span>
				<b>{habit.name}</b>
				<small>{status}</small>
			</span>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M5 12.5 10 17.5 19.5 7" />
			</svg>
		</button>
	</form>
	<EditLink id={habit.id} name={habit.name} />
</div>

<style>
	.row {
		display: flex;
		gap: 4px;
		align-items: center;
		border-top: 1px solid var(--line);
	}

	form {
		flex: 1;
		min-width: 0;
	}

	button {
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: 60px;
		padding: 8px 0;
		text-align: left;
		overflow-wrap: anywhere;
		touch-action: manipulation;
	}

	small {
		display: block;
	}

	svg {
		flex: none;
		width: 32px;
		padding: 5px;
		border: 2px solid var(--mute);
		border-radius: 50%;
		fill: none;
		stroke: transparent;
		stroke-width: 3.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	[aria-pressed='true'] svg {
		border-color: var(--accent);
		background: var(--accent);
		stroke: var(--on-accent);
	}
</style>
