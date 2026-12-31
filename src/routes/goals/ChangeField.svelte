<script lang="ts">
	/** A new total, or with a sign what's added or taken out. A phone's keyboard for numbers has no signs. */
	interface Props {
		id: string;
		unit: string;
		describedby: string;
	}
	let { id, unit, describedby }: Props = $props();
</script>

<div class="field">
	{#if unit === '$'}<span aria-hidden="true">$</span>{/if}
	<input
		{id}
		name="amount"
		autocomplete="off"
		placeholder="Such as +200"
		aria-describedby={describedby}
		required
	/>
	{#if unit && unit !== '$'}<span aria-hidden="true">{unit}</span>{/if}
</div>

<style>
	input::placeholder {
		font-weight: 400;
	}
</style>
