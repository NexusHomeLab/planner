<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A short message at the bottom of the page. `children` can hold an undo button. */
	let { message, children }: { message: string | undefined; children?: Snippet } = $props();
</script>

<!-- Always on the page, so screen readers notice when the message changes. -->
<div role="status">
	{#if message}
		<div class="toast">
			<span>{message}</span>
			{@render children?.()}
		</div>
	{/if}
</div>

<style>
	.toast {
		position: fixed;
		bottom: 24px;
		left: 50%;
		z-index: 3;
		display: flex;
		gap: 10px;
		align-items: center;
		width: max-content;
		max-width: calc(100% - 32px);
		min-height: 52px;
		padding: 4px 18px;
		border: 1px solid var(--porphyry-line);
		border-radius: var(--radius);
		background: var(--porphyry);
		color: var(--marble);
		overflow-wrap: anywhere;
		translate: -50%;
	}

	@media (max-width: 820px) {
		.toast {
			bottom: calc(76px + env(safe-area-inset-bottom));
		}
	}
</style>
