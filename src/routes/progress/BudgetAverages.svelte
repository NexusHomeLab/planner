<script lang="ts">
	import { formatAmount } from '#lib/format.ts';
	import Change from './Change.svelte';
	import PartLabels from './PartLabels.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** Averages of 10 and more don't need decimals. */
	const amount = (value: number, unit: string) =>
		formatAmount(value >= 10 ? Math.round(value) : Math.round(value * 10) / 10, unit);
</script>

<section class="card">
	<h2>Budgets</h2>
	<ul>
		{#each data.budgets as { id, name, unit, period, average, total, change, byPart, top } (id)}
			<li>
				<h3>{name}</h3>
				{#if average === null}
					<p>Not enough yet</p>
				{:else}
					<p>
						<strong>
							{amount(average.used, unit)}
							{#if average.limit !== null}<small>a {period}</small>{/if}
						</strong>
						<Change {change} text={(size) => `${Math.round(size * 100)}%`} />
					</p>
					<small>
						{#if average.limit === null}
							logged. The limit is for a {period}.
						{:else}
							limit {amount(average.limit, unit)}, {formatAmount(total, unit)} in total
						{/if}
					</small>
					<div
						class="bars"
						role="img"
						aria-label={byPart
							.flatMap((part, i) => {
								if (data.parts[i].later) return [];
								const value = part ? amount(part.used, unit) : 'none';
								return `${data.parts[i].label} ${value}${part && !part.within ? ', over limit' : ''}`;
							})
							.join('; ')}
					>
						{#each byPart as part, i (i)}
							<span>
								{#if part}
									<i class={{ over: !part.within }} style:height="{(part.used / top) * 100}%"></i>
									{#if part.limit !== null}
										<u style:bottom="{(part.limit / top) * 100}%"></u>
									{/if}
								{/if}
							</span>
						{/each}
					</div>
					<PartLabels parts={data.parts} />
				{/if}
			</li>
		{/each}
	</ul>
	<div class="legend" aria-hidden="true">
		<small><i></i>Within limit</small>
		<small><i class="over"></i>Over limit</small>
		<small><u></u>Limit</small>
	</div>
</section>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr));
		gap: 30px;
		margin: 16px 0 0;
		padding: 0;
		list-style: none;
	}

	h3 {
		font-size: 19px;
		overflow-wrap: anywhere;
	}

	p {
		display: flex;
		flex-wrap: wrap;
		gap: 0 8px;
		align-items: baseline;
		justify-content: space-between;
		margin: 4px 0 0;
	}

	strong {
		font: 400 32px/1.1 var(--head);
	}

	strong small {
		font-family: var(--body);
	}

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

	.bars .over,
	.legend .over {
		background: var(--over);
	}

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

	.legend u {
		height: 0;
		border-top: 2px dashed var(--ink);
		border-radius: 0;
		background: none;
		vertical-align: 4px;
	}
</style>
