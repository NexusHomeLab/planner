<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { formatSlot } from '#lib/format.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import type { Suggestion } from '#lib/suggestion.ts';

	/** What the person's assistant suggests for today. Nothing joins the list until the person adds it. */
	let { suggestions, timeZone }: { suggestions: Suggestion[]; timeZone: string } = $props();

	let title = $state<HTMLElement>();
	/** To the next suggestion, or to the list when that was the last one. */
	const otherwise = () => (title?.isConnected ? title : document.getElementById('todos'));

	// One that's on the page goes when its time is over.
	$effect(() => {
		const ends = suggestions.flatMap(({ slot }) => slot?.end ?? []);
		if (!ends.length) return;
		const left = Math.min(...ends) - Date.now() + 1000;
		// When the clock here is ahead of the server's, it's still there. Then wait a while before asking again.
		const wait = left > 0 ? left : 30_000;
		const timer = setTimeout(() => void invalidateAll(), wait);
		return () => clearTimeout(timer);
	});
</script>

<section class="card" aria-labelledby="open-time">
	<h3 id="open-time" tabindex="-1" bind:this={title}>For your open time</h3>
	<small>Suggested by your assistant</small>
	<ul>
		{#each suggestions as { id, name, reason, slot } (id)}
			<li>
				{#if slot}<p class="time">{formatSlot(slot, timeZone)}</p>{/if}
				<h4>{name}</h4>
				<small>{reason}</small>
				<form method="POST" {@attach enhance(keepFocus({ otherwise }))}>
					<input type="hidden" name="suggestion" value={id} />
					<button class="button" formaction="?/addSuggestion" aria-label="Add to today: {name}">
						Add to today
					</button>
					<button class="pill" formaction="?/declineSuggestion" aria-label="Not today: {name}">
						Not today
					</button>
				</form>
			</li>
		{/each}
	</ul>
</section>

<style>
	h3 {
		margin-bottom: 4px;
		font-size: 23px;
	}

	small {
		display: block;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		margin-top: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	.time {
		margin: 0 0 4px;
		font: 400 21px var(--head);
	}

	h4 {
		margin: 0;
		font-size: 17px;
		font-weight: 600;
	}

	form {
		display: flex;
		gap: 8px;
		margin-top: 12px;
	}

	@media (max-width: 820px) {
		.card {
			padding: 20px 16px;
		}

		button {
			flex: 1;
		}
	}
</style>
