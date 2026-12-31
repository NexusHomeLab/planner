<script lang="ts">
	import DateField from '#lib/DateField.svelte';
	import { enhance } from '$app/forms';
	import { addDays } from '#lib/day.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import type { PageData } from './$types';

	/** Logs what was forgotten on an earlier day: a step that was finished, or an amount that was added. */
	let { goal, today }: { goal: PageData['goals'][number]; today: string } = $props();

	const yesterday = $derived(addDays(today, -1));
	const open = $derived(goal.steps.filter((step) => !step.finishedDay));
	const hasSteps = $derived(goal.steps.length > 0);
</script>

{#if goal.startDay < today && (!hasSteps || open.length)}
	<details>
		<summary>Log for an earlier day</summary>
		<form
			method="POST"
			action={hasSteps ? '?/finishStep' : '?/addAmount'}
			aria-label="Earlier day of {goal.name}"
			{@attach enhance(keepFocus())}
		>
			<div>
				<label for="earlier-{goal.id}">Day</label>
				<DateField
					{today}
					id="earlier-{goal.id}"
					name="day"
					min={goal.startDay}
					max={yesterday}
					value={yesterday}
					required
				/>
			</div>
			{#if hasSteps}
				<div>
					<label for="step-{goal.id}">Finished step</label>
					<select id="step-{goal.id}" name="step">
						{#each open as step (step.id)}<option value={step.id}>{step.name}</option>{/each}
					</select>
				</div>
			{:else}
				<input type="hidden" name="tracker" value={goal.id} />
				<div>
					<label for="added-{goal.id}">Added that day{goal.unit && `, in ${goal.unit}`}</label>
					<input
						id="added-{goal.id}"
						name="amount"
						type="number"
						inputmode="decimal"
						min="0.01"
						step="any"
						required
					/>
				</div>
			{/if}
			<button class="pill">Save</button>
		</form>
	</details>
{/if}

<style>
	form {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px 8px;
		align-items: end;
		padding: 6px 0 12px;
	}

	button {
		grid-column: 1 / -1;
	}
</style>
