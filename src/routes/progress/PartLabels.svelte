<script lang="ts">
	/** What each bar or square above it stands for. Screen readers get the names with the values instead. */
	let { parts }: { parts: { label: string }[] } = $props();
</script>

<div aria-hidden="true">
	{#each parts as { label }, i (i)}
		<!-- A year has no room for more than a letter. -->
		<small>{parts.length > 7 ? label[0] : label}</small>
	{/each}
</div>

<style>
	div {
		display: flex;
		gap: 3px;
	}

	small {
		flex: 1 1 0;
		min-width: 0;
		font-size: 12px;
		text-align: center;
		white-space: nowrap;
	}
</style>
