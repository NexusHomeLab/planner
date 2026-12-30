<script lang="ts">
	import ProgressBar from '#lib/ProgressBar.svelte';
	import EditLink from './EditLink.svelte';
	import LogRow from './LogRow.svelte';
	import TotalField from './TotalField.svelte';

	/** A budget or a goal with its bar, and with a field for the day's total if there's a day to log on. */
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
			/** Where that came from, if a key sent it. */
			source?: string;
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
				{#if row.source}<small>{row.source}</small>{/if}
			</div>
			<EditLink id={row.id} name={row.name} />
			{#snippet control()}
				<TotalField
					id={row.id}
					name={row.name}
					unit={row.unit}
					amount={row.amount ?? null}
					{day}
					{keepDay}
					{oneDay}
				/>
			{/snippet}
		</LogRow>
		{@render bar()}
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
</style>
