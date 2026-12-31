<script lang="ts">
	import { enhance } from '$app/forms';
	import DateField from '#lib/DateField.svelte';
	import { addDays } from '#lib/day.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import RequestId from '#lib/RequestId.svelte';
	import ChangeField from './ChangeField.svelte';
	import MeasuredField from './MeasuredField.svelte';
	import type { PageData } from './$types';

	/** Logs what was forgotten on an earlier day: a change of the amount, or a step that was finished. */
	let { goal, today }: { goal: PageData['goals'][number]; today: string } = $props();

	const yesterday = $derived(addDays(today, -1));
	const open = $derived(goal.steps.filter((step) => !step.finishedDay));
</script>

{#snippet day(id: string)}
	<div>
		<label for="{id}-{goal.id}">Day</label>
		<DateField
			{today}
			id="{id}-{goal.id}"
			name="day"
			min={goal.startDay}
			max={yesterday}
			value={yesterday}
			required
		/>
	</div>
{/snippet}

{#if goal.startDay < today && (goal.reachedBy !== 'steps' || open.length)}
	<details>
		<summary>Log for an earlier day</summary>
		{#if goal.reachedBy === 'number'}
			<form
				method="POST"
				action="?/measure"
				aria-label="Earlier measurement for {goal.name}"
				{@attach enhance(keepFocus())}
			>
				<input type="hidden" name="tracker" value={goal.id} />
				{@render day('measured')}
				<div>
					<label for="measurement-{goal.id}">Measured</label>
					<MeasuredField
						id="measurement-{goal.id}"
						unit={goal.unit}
						describedby="clear-{goal.id}"
					/>
				</div>
				<small id="clear-{goal.id}">Leave it empty to remove what’s there for that day.</small>
				<button class="pill">Save</button>
			</form>
		{:else if goal.reachedBy === 'total'}
			<form
				method="POST"
				action="?/changeTotal"
				aria-label="Earlier check-in for {goal.name}"
				{@attach enhance(keepFocus())}
			>
				<input type="hidden" name="tracker" value={goal.id} />
				<RequestId />
				{@render day('earlier')}
				<div>
					<label for="changed-{goal.id}">Check-in</label>
					<ChangeField id="changed-{goal.id}" unit={goal.unit} describedby="how-{goal.id}" />
				</div>
				<button class="pill">Save</button>
			</form>
		{/if}
		{#if open.length}
			<form
				method="POST"
				action="?/finishStep"
				aria-label="Earlier step of {goal.name}"
				{@attach enhance(keepFocus())}
			>
				{@render day('finished')}
				<div>
					<label for="step-{goal.id}">Finished step</label>
					<select id="step-{goal.id}" name="step">
						{#each open as step (step.id)}<option value={step.id}>{step.name}</option>{/each}
					</select>
				</div>
				<button class="pill">Save</button>
			</form>
		{/if}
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

	:is(button, small) {
		grid-column: 1 / -1;
	}
</style>
