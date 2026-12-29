<script lang="ts">
	/** What the colours and the line of `AmountBars` mean. */
	let { met, missed, line }: { met: string; missed: string; line: string } = $props();
</script>

<div class="legend" aria-hidden="true">
	<small><i></i>{met}</small>
	<small><i class="missed"></i>{missed}</small>
	<small><u></u>{line}</small>
</div>

<style>
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 18px;
		margin-top: 16px;
	}

	.legend :is(i, u) {
		display: inline-block;
		width: 16px;
		height: 12px;
		margin-right: 6px;
		border-radius: 3px;
		background: var(--within);
	}

	.legend .missed {
		background: var(--over);
	}

	.legend u {
		height: 0;
		border-top: 2px dashed var(--ink);
		border-radius: 0;
		background: none;
		vertical-align: 4px;
	}
</style>
