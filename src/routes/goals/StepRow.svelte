<script lang="ts">
	import CheckRow from '#lib/CheckRow.svelte';
	import type { Step } from '#lib/tracker.ts';

	/** A step of a goal, to check off or to take back. */
	let { step, day }: { step: Step; day: string } = $props();

	const finished = $derived(step.finishedDay !== null);
</script>

<CheckRow name={step.name} {finished} action={finished ? '?/reopenStep' : '?/finishStep'}>
	{#snippet fields()}
		<!-- Taking it back is only possible for the day it was finished on. -->
		<input type="hidden" name="day" value={step.finishedDay ?? day} />
		<input type="hidden" name="step" value={step.id} />
	{/snippet}
</CheckRow>
