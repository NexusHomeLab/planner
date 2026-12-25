<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAmount } from '#lib/format.ts';
	import ProgressBar from '#lib/ProgressBar.svelte';
	import { quickAmounts } from '#lib/quick-amounts.ts';
	import EditLink from './EditLink.svelte';
	import type { Step } from '#lib/tracker.ts';

	/** A budget or a goal: its bar, and buttons to add to it or to finish the next step. */
	interface Props {
		row: {
			id: number;
			name: string;
			unit: string;
			value: number;
			target: number;
			pace: number | null;
			/** Only for goals with steps, which have no amounts to add. */
			steps?: { next: Step | null; finishedThatDay: Step[] };
		};
		/** The day to log on. Without it there are no buttons. */
		day?: string;
		/** The most important number, at the end of the first line. */
		headline: string;
		detail: string;
		over?: boolean;
	}
	let { row, day, headline, detail, over = false }: Props = $props();

	const share = $derived(row.value / row.target);
	const amounts = $derived(quickAmounts(row.target));
	const label = (amount: number) =>
		`Add ${amounts.length === 1 && row.unit !== '$' ? 'one' : formatAmount(amount, row.unit)}`;
</script>

<div class="row">
	<div class="line">
		<h3>{row.name}</h3>
		<b>{headline}</b>
		{#if day}<EditLink id={row.id} name={row.name} />{/if}
	</div>
	<ProgressBar
		value={share}
		pace={row.pace}
		{over}
		label="{Math.floor(share * 100)}%{row.pace === null
			? ''
			: `, an even pace is ${Math.round(row.pace * 100)}%`}"
	/>
	<small>{detail}</small>
	{#if !day}
		<!-- Only shown, as on the Progress page. -->
	{:else if row.steps}
		{#each row.steps.finishedThatDay as step (step.id)}
			<form method="POST" action="?/reopenStep&day={day}" class="step" {@attach enhance()}>
				<input type="hidden" name="step" value={step.id} />
				<span>Finished “{step.name}”</span>
				<button class="quiet" aria-label="Not finished: {step.name}">Not finished</button>
			</form>
		{/each}
		{#if row.steps.next}
			<form method="POST" action="?/finishStep&day={day}" class="step" {@attach enhance()}>
				<input type="hidden" name="step" value={row.steps.next.id} />
				<button class="pill">Finish “{row.steps.next.name}”</button>
			</form>
		{/if}
	{:else}
		<div class="add">
			{#each amounts as amount (amount)}
				<form method="POST" action="?/add&day={day}" {@attach enhance()}>
					<input type="hidden" name="tracker" value={row.id} />
					<button
						name="amount"
						value={amount}
						class="pill"
						aria-label="{label(amount)} to {row.name}"
					>
						{label(amount)}
					</button>
				</form>
			{/each}
			<form method="POST" action="?/add&day={day}" class="other" {@attach enhance()}>
				<input type="hidden" name="tracker" value={row.id} />
				<input
					name="amount"
					type="number"
					inputmode="decimal"
					min="0"
					step="any"
					placeholder="Other"
					aria-label="Other amount for {row.name}"
					required
				/>
				<button class="pill" aria-label="Add other amount to {row.name}">Add</button>
			</form>
		</div>
	{/if}
</div>

<style>
	.row {
		padding: 16px 0;
		border-top: 1px solid var(--line);
	}

	:global(.head) + .row {
		border: 0;
	}

	.line {
		display: flex;
		gap: 4px 12px;
		align-items: center;
	}

	h3 {
		flex: 1;
		min-width: 0;
		font-size: 19px;
		overflow-wrap: anywhere;
	}

	b {
		flex: none;
		font: 400 20px var(--head);
	}

	.add,
	.other {
		display: flex;
		gap: 6px;
	}

	.add {
		margin-top: 10px;
	}

	.other input[type='number'] {
		width: 104px;
		min-width: 0;
		min-height: 44px;
		border-radius: 22px;
	}

	.step {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		align-items: center;
		margin-top: 10px;
		overflow-wrap: anywhere;
	}

	.step .pill {
		white-space: normal;
	}

	@media (max-width: 480px) {
		b {
			font-size: 18px;
		}

		.add form:nth-child(2):not(.other) {
			display: none;
		}

		.other,
		.other input[type='number'] {
			flex: 1;
			min-width: 0;
		}
	}
</style>
