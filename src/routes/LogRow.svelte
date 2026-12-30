<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * What something is on the left, and how to log it on the right. The right part is equally wide in every row, so fields
	 * and buttons line up. With little room it goes under the left part and is as wide as the row.
	 */
	let { children, control }: { children: Snippet; control?: Snippet } = $props();
</script>

<div class="outer">
	<div class="row">
		<div class="what">{@render children()}</div>
		{#if control}<div class="control">{@render control()}</div>{/if}
	</div>
</div>

<style>
	.outer {
		container-type: inline-size;
	}

	.row {
		display: flex;
		gap: 10px 16px;
		align-items: center;
	}

	.what {
		display: flex;
		flex: 1;
		gap: 4px;
		align-items: center;
		justify-content: space-between;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.control {
		flex: none;
		width: 200px;
	}

	@container (max-width: 419px) {
		.row {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}

		.control {
			width: auto;
		}
	}
</style>
