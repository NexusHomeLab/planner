<script lang="ts">
	import { formatAmount, formatAverage } from '#lib/format.ts';
	import AmountBars from './AmountBars.svelte';
	import BarLegend from './BarLegend.svelte';
	import Change from './Change.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="card">
	<h2>Budgets</h2>
	<ul>
		{#each data.budgets as { id, name, unit, period, average, total, change, byPart } (id)}
			<li>
				<h3>{name}</h3>
				{#if average === null}
					<p>Not enough yet</p>
				{:else}
					<p>
						<strong>
							{formatAverage(average.used, unit)}
							{#if average.limit !== null}<small>a {period}</small>{/if}
						</strong>
						<Change {change} text={(size) => `${Math.round(size * 100)}%`} />
					</p>
					<small>
						{#if average.limit === null}
							logged. The limit is for a {period}.
						{:else}
							limit {formatAverage(average.limit, unit)}, {formatAmount(total, unit)} in total
						{/if}
					</small>
					<AmountBars
						parts={data.parts}
						bars={byPart.map(
							(part) => part && { value: part.used, line: part.limit, missed: !part.within }
						)}
						text={(value: number) => formatAverage(value, unit)}
						missed="over limit"
					/>
				{/if}
			</li>
		{/each}
	</ul>
	<BarLegend met="Within limit" missed="Over limit" line="Limit" />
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
</style>
