<script lang="ts">
	import { enhance } from '$app/forms';
	import ProgressBar from '#lib/ProgressBar.svelte';
	import EditLink from './EditLink.svelte';
	import LogRow from './LogRow.svelte';
	import TotalField from './TotalField.svelte';
	import type { Step } from '#lib/tracker.ts';

	/** A budget or a goal: its bar, and a field for the day's total or a button to finish the next step. */
	interface Props {
		row: {
			id: number;
			name: string;
			unit: string;
			value: number;
			target: number;
			pace: number | null;
			/** What was logged on `day` alone. Null when nothing was. */
			amount?: number | null;
			/** Only for goals with steps, which have no amounts. */
			steps?: { next: Step | null; finishedThatDay: Step[] };
		};
		/** The day to log on. Without it, the row is only shown. */
		day?: string;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay?: string;
		/** Whether the row's numbers are for longer than that day. */
		oneDay?: boolean;
		/** The most important number. */
		headline: string;
		detail: string;
		over?: boolean;
	}
	let { row, day, keepDay = '', oneDay = false, headline, detail, over = false }: Props = $props();

	const share = $derived(row.value / row.target);
</script>

{#snippet bar()}
	<ProgressBar
		value={share}
		pace={row.pace}
		{over}
		label="{Math.floor(share * 100)}%{row.pace === null
			? ''
			: `, an even pace is ${Math.round(row.pace * 100)}%`}"
	/>
{/snippet}

<div class="row">
	{#if day}
		<LogRow>
			<div>
				<b>{row.name}</b>
				<small class={{ over }}><span>{headline}</span>, {detail}</small>
			</div>
			<EditLink id={row.id} name={row.name} />
			{#snippet control()}
				{#if !row.steps}
					<TotalField
						id={row.id}
						name={row.name}
						unit={row.unit}
						amount={row.amount ?? null}
						{day}
						{keepDay}
						{oneDay}
					/>
				{:else if row.steps.next}
					<form method="POST" action="?/finishStep{keepDay}" {@attach enhance()}>
						<input type="hidden" name="day" value={day} />
						<input type="hidden" name="step" value={row.steps.next.id} />
						<button class="pill">Finish “{row.steps.next.name}”</button>
					</form>
				{/if}
			{/snippet}
		</LogRow>
		{@render bar()}
		{#each row.steps?.finishedThatDay as step (step.id)}
			<LogRow>
				<span>Finished “{step.name}”</span>
				{#snippet control()}
					<form method="POST" action="?/reopenStep{keepDay}" {@attach enhance()}>
						<input type="hidden" name="day" value={day} />
						<input type="hidden" name="step" value={step.id} />
						<button class="pill" aria-label="Not finished: {step.name}">Not finished</button>
					</form>
				{/snippet}
			</LogRow>
		{/each}
	{:else}
		<div class="line">
			<h3>{row.name}</h3>
			<b>{headline}</b>
		</div>
		{@render bar()}
		<small>{detail}</small>
	{/if}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 6px;
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}

	.line {
		display: flex;
		gap: 4px 12px;
		align-items: center;
		justify-content: space-between;
	}

	h3,
	b {
		min-width: 0;
		font: 600 17px/1.45 var(--body);
		overflow-wrap: anywhere;
	}

	.line b {
		flex: none;
	}

	.over {
		color: var(--over);
	}

	small {
		display: block;
	}

	button {
		width: 100%;
		overflow-wrap: anywhere;
		white-space: normal;
	}
</style>
