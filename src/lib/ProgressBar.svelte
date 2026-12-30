<script lang="ts">
	interface Props {
		/** From 0 to 1. More than 1 fills the bar. */
		value: number;
		/** Where the even-pace mark goes, from 0 to 1. */
		pace?: number | null;
		over?: boolean;
		/** What the bar shows, for screen readers. Leave it out if the text next to it says the same. */
		label?: string;
	}
	let { value, pace = null, over = false, label }: Props = $props();
</script>

<div class={['bar', { over }]} role={label && 'img'} aria-label={label}>
	<i style:width="{Math.min(value, 1) * 100}%"></i>
	{#if pace !== null}<u style:left="{pace * 100}%"></u>{/if}
</div>

<style>
	.bar {
		position: relative;
		height: 7px;
		margin: 10px 0 8px;
		background: var(--line);
	}

	i {
		position: absolute;
		inset: 0 auto 0 0;
		background: var(--bar);
		transition: width 0.5s ease-out;
	}

	.over i {
		background: var(--over);
	}

	u {
		position: absolute;
		inset: -5px auto;
		width: 2px;
		margin-left: -1px;
		background: var(--ink);
	}
</style>
