<script lang="ts">
	import DateField from '#lib/DateField.svelte';
	import { enhance } from '$app/forms';
	import { formatNear } from '#lib/format.ts';
	import { daysOfGrace, missedStep } from '#lib/goal.ts';
	import type { Tracker } from '#lib/tracker.ts';

	/** What made a goal fall, and a form to start again with the steps that are left. */
	let { goal, day }: { goal: Pick<Tracker, 'id' | 'steps'>; day: string } = $props();

	const missed = $derived(missedStep(goal, day));
</script>

<form method="POST" action="?/rebuild" {@attach enhance()}>
	{#if missed}
		<p>
			“{missed.name}” was due on {formatNear(missed.dueDay, day)} and wasn’t done within
			{daysOfGrace} days.
		</p>
	{/if}
	<input type="hidden" name="goal" value={goal.id} />
	<label for="rebuild-{goal.id}">New due day</label>
	<div>
		<DateField
			today={day}
			id="rebuild-{goal.id}"
			name="dueDay"
			min={day}
			aria-describedby="spread-{goal.id}"
			required
		/>
		<button class="button">Rebuild</button>
	</div>
	<small id="spread-{goal.id}">
		The steps that are left are spread evenly up to that day. You can change each date after.
	</small>
</form>

<style>
	p {
		margin: 8px 0 14px;
	}

	div {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 8px;
		margin-bottom: 8px;
	}
</style>
