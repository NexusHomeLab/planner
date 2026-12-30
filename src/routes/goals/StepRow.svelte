<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Step } from '#lib/tracker.ts';

	/** A step of a goal, with a box to check it off or to take that back. */
	let { step, day }: { step: Step; day: string } = $props();

	const finished = $derived(step.finishedDay !== null);
</script>

<form
	method="POST"
	action={finished ? '?/reopenStep' : '?/finishStep'}
	class={{ finished }}
	{@attach enhance()}
>
	<!-- Taking it back is only possible for the day it was finished on. -->
	<input type="hidden" name="day" value={step.finishedDay ?? day} />
	<input type="hidden" name="step" value={step.id} />
	<button role="checkbox" aria-checked={finished} aria-label={step.name}>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			{#if finished}<path d="M6 12.5l4 4 8-9" />{/if}
		</svg>
	</button>
	<b>{step.name}</b>
</form>

<style>
	form {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr);
		align-items: center;
		min-height: 56px;
		padding: 4px 0;
		border-bottom: 1px solid var(--line);
	}

	button {
		display: grid;
		width: 44px;
		height: 44px;
		padding: 0;
		place-items: center;
	}

	svg {
		width: 22px;
		height: 22px;
		border: 1.5px solid var(--edge);
		border-radius: 2px;
		fill: none;
		stroke: var(--card);
		stroke-width: 3;
	}

	b {
		font-weight: 600;
	}

	.finished svg {
		border-color: var(--good);
		background: var(--good);
	}

	.finished b {
		color: var(--mute);
		text-decoration: line-through;
	}
</style>
