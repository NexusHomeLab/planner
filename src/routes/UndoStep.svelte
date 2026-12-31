<script lang="ts">
	import { enhance } from '$app/forms';

	/** Takes back a step that was just finished. */
	let { step, keepDay = '' }: { step: { stepId: number; day: string }; keepDay?: string } =
		$props();
</script>

<form method="POST" action="?/reopenStep{keepDay}" {@attach enhance()}>
	<input type="hidden" name="day" value={step.day} />
	<input type="hidden" name="step" value={step.stepId} />
	<button class="quiet">Undo</button>
</form>
