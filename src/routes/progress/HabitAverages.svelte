<script lang="ts">
	import { formatAmount, formatAverage } from '#lib/format.ts';
	import AmountBars from './AmountBars.svelte';
	import BarLegend from './BarLegend.svelte';
	import Change from './Change.svelte';
	import type { PageData } from './$types';

	/** The average amount of each habit that has one, how far that is from its target, and what would reach it. */
	let { data }: { data: PageData } = $props();

	const habits = $derived(
		data.habits.flatMap(({ id, name, amounts }) => (amounts ? { id, name, ...amounts } : []))
	);

	function gap(difference: number, unit: string): string {
		const size = formatAverage(Math.abs(difference), unit);
		if (!/[1-9]/.test(size)) return 'on target';
		return `${size} ${difference < 0 ? 'below' : 'above'}`;
	}

	/** Rounded up, so it's never too little. The first rounding takes away the tiny errors of dividing. */
	function atLeast(amount: number, unit: string): string {
		const step = amount >= 100 ? 1 : 10;
		return formatAmount(Math.ceil(Math.round(amount * step * 1000) / 1000) / step, unit);
	}
</script>

{#if habits.length}
	<section class="card">
		<h2>Average amounts</h2>
		<ul>
			{#each habits as { id, name, unit, average, change, needed, byPart } (id)}
				<li>
					<h3>{name}</h3>
					{#if average === null}
						<p>Not enough yet</p>
					{:else}
						<p>
							<strong>{formatAverage(average.logged, unit)} <small>a day</small></strong>
							<Change {change} text={(size: number) => formatAverage(size, unit)} />
						</p>
						<small>
							target {formatAverage(average.target, unit)}, {gap(
								average.logged - average.target,
								unit
							)}, {average.days}
							{average.days === 1 ? 'day' : 'days'} logged
						</small>
						<AmountBars
							parts={data.parts}
							bars={byPart.map(
								(part) =>
									part && {
										value: part.logged,
										line: part.target,
										missed: part.logged < part.target
									}
							)}
							text={(value: number) => formatAverage(value, unit)}
							missed="below target"
						/>
						{#if needed !== null}
							<p class="needed">
								{atLeast(needed, unit)} a day from today brings this {data.view}’s average to the
								target.
							</p>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
		<BarLegend met="Reached target" missed="Below target" line="Target" />
	</section>
{/if}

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

	.needed {
		margin-top: 10px;
		font-size: 15px;
	}
</style>
