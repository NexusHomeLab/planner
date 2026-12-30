<script lang="ts">
	import { enhance } from '$app/forms';

	/** The day's total, to replace or to clear. */
	interface Props {
		id: number;
		name: string;
		/** Null when nothing was logged, which isn't the same as 0. */
		amount: number | null;
		day: string;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay: string;
		/** Says that the field is for one day, when the numbers next to it are for longer. */
		oneDay?: boolean;
	}
	let { id, name, amount, day, keepDay, oneDay = false }: Props = $props();

	const hint = $props.id();
</script>

<!-- Not reset after saving: the field goes on showing the day's total. -->
<form
	method="POST"
	action="?/set{keepDay}"
	{@attach enhance(
		() =>
			({ update }) =>
				update({ reset: false })
	)}
>
	<input type="hidden" name="day" value={day} />
	<input type="hidden" name="tracker" value={id} />
	<input
		name="amount"
		type="number"
		inputmode="decimal"
		min="0"
		step="any"
		placeholder="Total"
		aria-label="Total for {name}"
		aria-describedby={oneDay ? hint : undefined}
		value={amount ?? ''}
	/>
	<button class="pill" aria-label="Save total for {name}">Save</button>
</form>
{#if oneDay}<small id={hint}>For this day only</small>{/if}

<style>
	form {
		display: flex;
		gap: 6px;
	}

	input[type='number'] {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		border-radius: 22px;
	}

	small {
		display: block;
		padding: 2px 0 0 14px;
	}
</style>
