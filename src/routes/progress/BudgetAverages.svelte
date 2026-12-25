<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatAmount, formatShortDay } from '#lib/format.ts';
	import Change from './Change.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const first = $derived(formatShortDay(data.weeks[0][0]));
	const last = $derived(formatShortDay(data.weeks.at(-1)![1]));

	/** Averages of 10 and more don't need decimals. */
	const amount = (value: number, unit: string) =>
		formatAmount(value >= 10 ? Math.round(value) : Math.round(value * 10) / 10, unit);
</script>

<section class="card">
	<div class="head">
		<h2>Budget averages</h2>
		<div class="segments" role="group" aria-label="Average per">
			{#each ['day', 'week', 'month'] as per (per)}
				<a
					href={resolve(`/progress?weeks=${data.count}&per=${per}`)}
					aria-current={data.per === per ? 'true' : undefined}
					data-sveltekit-noscroll
				>
					Per {per}
				</a>
			{/each}
		</div>
	</div>
	<ul>
		{#each data.budgets as { id, name, unit, average, change, byWeek, top } (id)}
			<li>
				<h3>{name}</h3>
				{#if average === null}
					<p>Not enough yet</p>
				{:else}
					<p>
						<strong>{amount(average.used, unit)}</strong>
						<Change {change} text={(size) => `${Math.round(size * 100)}%`} />
					</p>
					<small>limit {amount(average.limit, unit)}</small>
					<div
						class="bars"
						role="img"
						aria-label="By week, from {first}: {byWeek
							.map((week) =>
								week ? `${amount(week.used, unit)}${week.within ? '' : ', over limit'}` : 'none'
							)
							.join('; ')}"
					>
						{#each byWeek as week, i (i)}
							<span>
								{#if week}
									<i class={{ over: !week.within }} style:height="{(week.used / top) * 100}%"></i>
									<u style:bottom="{(week.limit / top) * 100}%"></u>
								{/if}
							</span>
						{/each}
					</div>
					<div class="ends"><small>{first}</small><small>{last}</small></div>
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
	.head {
		align-items: center;
	}

	.segments {
		background: var(--soft);
	}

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

	.ends {
		display: flex;
		justify-content: space-between;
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
