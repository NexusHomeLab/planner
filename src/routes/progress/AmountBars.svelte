<script lang="ts">
	import PartLabels from './PartLabels.svelte';
	import type { PageData } from './$types';

	/** A bar for each part of the period, with a dashed line for its limit or target. One tracker per chart. */
	interface Props {
		parts: PageData['parts'];
		/** Null for a part without entries. */
		bars: ({ value: number; line: number | null; missed: boolean } | null)[];
		text: (value: number) => string;
		/** What a bar that missed its line is called. */
		missed: string;
	}
	let { parts, bars, text, missed }: Props = $props();

	const top = $derived(
		Math.max(...bars.map((bar) => (bar ? Math.max(bar.value, bar.line ?? 0) : 0))) * 1.05 || 1
	);
	const label = $derived(
		bars
			.flatMap((bar, i) =>
				parts[i].later
					? []
					: `${parts[i].label} ${bar ? text(bar.value) : 'none'}${bar?.missed ? `, ${missed}` : ''}`
			)
			.join('; ')
	);
</script>

<div class="bars" role="img" aria-label={label}>
	{#each bars as bar, i (i)}
		<span>
			{#if bar}
				<i class={{ missed: bar.missed }} style:height="{(bar.value / top) * 100}%"></i>
				{#if bar.line !== null}
					<u style:bottom="{(bar.line / top) * 100}%"></u>
				{/if}
			{/if}
		</span>
	{/each}
</div>
<PartLabels {parts} />

<style>
	.bars {
		display: flex;
		height: 104px;
		margin: 18px 0 6px;
		border-bottom: 2px solid var(--line);
	}

	.bars span {
		position: relative;
		flex: 1;
	}

	.bars i {
		position: absolute;
		inset: auto 2px 0;
		border-radius: 4px 4px 0 0;
		background: var(--within);
	}

	.bars u {
		position: absolute;
		inset-inline: 0;
		border-top: 2px dashed var(--ink);
	}

	.bars .missed {
		background: var(--over);
	}
</style>
