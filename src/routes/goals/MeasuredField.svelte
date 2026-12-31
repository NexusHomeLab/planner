<script lang="ts">
	/** What was measured on one day. */
	interface Props {
		id: string;
		unit: string;
		value?: number;
		describedby?: string;
	}
	let { id, unit, value, describedby }: Props = $props();
</script>

<div class="field">
	{#if unit === '$'}<span aria-hidden="true">$</span>{/if}
	<!-- `defaultValue` is what the field goes back to when its form is emptied after saving. -->
	<input
		{id}
		name="amount"
		type="number"
		inputmode="decimal"
		min="0"
		step="any"
		{value}
		defaultValue={value}
		aria-describedby={describedby}
	/>
	{#if unit && unit !== '$'}<span aria-hidden="true">{unit}</span>{/if}
</div>
