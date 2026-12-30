<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A feeling or a tag. Its colour only comes from its id, so it stays the same and means nothing. */
	let { id, name, children }: { id: number; name: string; children?: Snippet } = $props();
</script>

<span style:--back="var(--tag-{(id % 5) + 1})">{name}{@render children?.()}</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		min-height: 28px;
		padding: 2px 8px;
		border-radius: 2px;
		background: var(--back);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
</style>
