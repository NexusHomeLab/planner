<script lang="ts">
	import CheckRow from '#lib/CheckRow.svelte';
	import { formatNear } from '#lib/format.ts';
	import { isLateStep, lastChance } from '#lib/goal.ts';
	import type { Step } from '#lib/tracker.ts';

	/** A step of a goal, to check off or to take back. */
	let { step, day }: { step: Step; day: string } = $props();

	const finished = $derived(step.finishedDay !== null);
	const late = $derived(isLateStep(step, day));

	function when({ dueDay }: Step): string {
		if (!dueDay || finished) return '';
		if (!late) return `By ${formatNear(dueDay, day)}`;
		return `Was due on ${formatNear(dueDay, day)}. Finish it by ${formatNear(lastChance(dueDay), day)}, or the arch falls.`;
	}
</script>

<CheckRow
	name={step.name}
	{finished}
	action={finished ? '?/reopenStep' : '?/finishStep'}
	detail={when(step)}
	{late}
>
	{#snippet fields()}
		<!-- Taking it back is only possible for the day it was finished on. -->
		<input type="hidden" name="day" value={step.finishedDay ?? day} />
		<input type="hidden" name="step" value={step.id} />
	{/snippet}
</CheckRow>
