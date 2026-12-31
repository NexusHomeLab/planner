<script lang="ts">
	import { enhance } from '$app/forms';
	import { keepFocus } from '#lib/keep-focus.ts';

	/** The day's total, to replace or to clear. */
	interface Props {
		id: number;
		name: string;
		unit: string;
		/** Null when nothing was logged, which isn't the same as 0. */
		amount: number | null;
		day: string;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay: string;
		/** Says that the field is for one day, when the numbers next to it are for longer. */
		oneDay?: boolean;
	}
	let { id, name, unit, amount, day, keepDay, oneDay = false }: Props = $props();

	const hint = $props.id();
	// Bound, because a plain value would erase what's typed once anything else here changes.
	let typed = $derived(amount);
	/** Until there's something to save, the button is quiet. */
	const changed = $derived(typed !== amount);
</script>

<!-- Not reset after saving: the field goes on showing the day's total. -->
<form method="POST" action="?/set{keepDay}" {@attach enhance(keepFocus({ reset: false }))}>
	<input type="hidden" name="day" value={day} />
	<input type="hidden" name="tracker" value={id} />
	<label class="field">
		{#if unit === '$'}<span aria-hidden="true">$</span>{/if}
		<input
			id="log-{id}"
			name="amount"
			type="number"
			inputmode="decimal"
			min="0"
			step="any"
			placeholder={unit ? '' : 'Total'}
			aria-label="Total for {name}"
			aria-describedby={oneDay ? hint : undefined}
			bind:value={typed}
		/>
		{#if unit && unit !== '$'}<span aria-hidden="true">{unit}</span>{/if}
	</label>
	<button class={changed ? 'button' : 'pill'} aria-label="Save total for {name}">Save</button>
</form>
{#if oneDay}<small id={hint}>For this day only</small>{/if}

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 72px;
		gap: 8px;
	}

	/* With its name in view after a link to it. */
	input {
		scroll-margin-top: 90px;
	}

	button {
		padding: 0;
	}

	small {
		display: block;
		padding-top: 2px;
	}
</style>
