<script lang="ts">
	/** How much a number went up or down. `text` writes the size, without a sign. */
	interface Props {
		change: number | null;
		text: (size: number) => string;
	}
	let { change, text }: Props = $props();

	const size = $derived(change === null ? '' : text(Math.abs(change)));
	const same = $derived(!/[1-9]/.test(size));
</script>

{#if change !== null}
	<span>
		{#if !same}
			<i aria-hidden="true">{change > 0 ? '▲' : '▼'}</i>
			<b>{change > 0 ? 'up' : 'down'}</b>
		{/if}
		{size}
	</span>
{/if}

<style>
	span {
		color: var(--mute);
		font-size: 15px;
		font-weight: 600;
		white-space: nowrap;
	}

	i {
		font-style: normal;
	}

	/* The arrow in words, for screen readers. */
	b {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
