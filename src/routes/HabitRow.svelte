<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAmount } from '#lib/format.ts';
	import { quickAmounts } from '#lib/quick-amounts.ts';
	import EditLink from './EditLink.svelte';
	import type { PageData } from './$types';

	/** A habit that's done or not takes one tap. One with an amount has a field for the day's total. */
	let { habit, day }: { habit: PageData['habits'][number]; day: string } = $props();

	const status = $derived.by(() => {
		if (habit.weekly) return `${habit.doneThisWeek} of ${habit.target} days this week`;
		if (!habit.hasAmount) return habit.done ? 'Done' : 'Not yet';
		const target = formatAmount(habit.target, habit.unit);
		if (habit.amount === null) return `At least ${target}`;
		const unit = habit.unit === '$' || habit.unit === 'min' ? habit.unit : '';
		return `${formatAmount(habit.amount, unit)} of ${target}${habit.done ? ', done' : ''}`;
	});
</script>

{#snippet tick()}
	<svg viewBox="0 0 24 24" aria-hidden="true" class={{ done: habit.done }}>
		<path d="M5 12.5 10 17.5 19.5 7" />
	</svg>
{/snippet}

{#snippet summary()}
	<span>
		<b>{habit.name}</b>
		<small>{status}</small>
	</span>
{/snippet}

<div class="row">
	{#if !habit.hasAmount}
		<form method="POST" action="?/set&day={day}" {@attach enhance()}>
			<input type="hidden" name="tracker" value={habit.id} />
			<input type="hidden" name="amount" value={habit.done ? '' : 1} />
			<button class="line" aria-pressed={habit.done}>
				{@render summary()}
				{@render tick()}
			</button>
		</form>
	{:else}
		<div class="line">
			{@render summary()}
			{#if habit.done}{@render tick()}{/if}
		</div>
	{/if}
	<EditLink id={habit.id} name={habit.name} />
</div>
{#if habit.hasAmount}
	<div class="log">
		<!-- Not reset after saving: the field goes on showing the day's total. -->
		<form
			method="POST"
			action="?/set&day={day}"
			class="total"
			{@attach enhance(
				() =>
					({ update }) =>
						update({ reset: false })
			)}
		>
			<input type="hidden" name="tracker" value={habit.id} />
			<input
				name="amount"
				type="number"
				inputmode="decimal"
				min="0"
				step="any"
				placeholder="Total"
				aria-label="Total for {habit.name}"
				value={habit.amount ?? ''}
			/>
			<button class="pill" aria-label="Save total for {habit.name}">Save</button>
		</form>
		{#each quickAmounts(habit.target) as amount (amount)}
			<form method="POST" action="?/add&day={day}" class="quick" {@attach enhance()}>
				<input type="hidden" name="tracker" value={habit.id} />
				<button
					name="amount"
					value={amount}
					class="pill"
					aria-label="Add {formatAmount(amount, '')} to {habit.name}"
				>
					Add {formatAmount(amount, '')}
				</button>
			</form>
		{/each}
	</div>
{/if}

<style>
	.row {
		display: flex;
		gap: 4px;
		align-items: center;
		border-top: 1px solid var(--line);
	}

	.row > form,
	.line {
		flex: 1;
		min-width: 0;
	}

	.line {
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

	svg.done {
		border-color: var(--accent);
		background: var(--accent);
		stroke: var(--on-accent);
	}

	.log,
	.total {
		display: flex;
		gap: 6px;
	}

	.log {
		padding-bottom: 14px;
	}

	.total input[type='number'] {
		width: 104px;
		min-width: 0;
		min-height: 44px;
		border-radius: 22px;
	}

	@media (max-width: 480px) {
		.quick:nth-child(3) {
			display: none;
		}

		.total,
		.total input[type='number'] {
			flex: 1;
		}
	}
</style>
