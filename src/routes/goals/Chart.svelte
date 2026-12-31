<script lang="ts">
	import { formatAmount, formatNear, formatShortAmount, formatShortDay } from '#lib/format.ts';
	import { dayMarks, placesIn, scale } from '#lib/goal-chart.ts';
	import type { PageData } from './$types';

	/**
	 * How a goal went, with dashes for an even pace up to the due day. A total has a step for each check-in. A number that's
	 * measured goes up and down, so its line is the average of 7 days.
	 */
	let { goal, today }: { goal: PageData['goals'][number]; today: string } = $props();

	const last = $derived(goal.dueDay && goal.dueDay > today ? goal.dueDay : today);
	const isMeasured = $derived(goal.reachedBy === 'number');
	const start = $derived(goal.start ?? 0);
	/** What each day has: its point, and what comes with it in words. */
	const days = $derived(
		isMeasured
			? goal.measured.map(({ day, amount: value, average }) => ({ day, value, other: average }))
			: goal.checkIns.map(({ day, amount, total }) => ({ day, value: total, other: amount }))
	);
	const values = $derived([start, goal.target, ...days.map(({ value }) => value)]);
	const ticks = $derived(scale(Math.min(...values), Math.max(...values)));
	const place = $derived(placesIn(goal.startDay, last, ticks));
	const line = $derived(
		isMeasured
			? `M${days.map(({ day, other }) => `${place.x(day)} ${place.y(other)}`).join('L')}`
			: `M0 ${place.y(0)}` +
					days.map(({ day, value }) => `H${place.x(day)}V${place.y(value)}`).join('') +
					`H${place.x(today)}`
	);
	const amount = (value: number) => formatAmount(value, goal.unit);
	const change = (value: number) => `${value < 0 ? '−' : '+'}${amount(Math.abs(value))}`;

	const tickName = (tick: number) =>
		Number.isInteger(tick)
			? formatShortAmount(tick, goal.unit)
			: formatAmount(tick, goal.unit === '$' ? '$' : '');
	const count = $derived(`${days.length} ${days.length === 1 ? 'day' : 'days'}`);

	/** The day closest to the mouse or finger. */
	let read = $state<(typeof days)[number]>();
	function point(event: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const at = ((event.clientX - left) / width) * 100;
		const distance = ({ day }: { day: string }) => Math.abs(place.x(day) - at);
		read = days.reduce((a, b) => (distance(b) < distance(a) ? b : a));
	}
</script>

<!-- Apart from the lines, which are stretched to the size of the chart. That would make circles oval. -->
{#snippet points()}
	<svg class="points">
		{#each days as { day, value } (day)}
			<circle cx="{place.x(day)}%" cy="{place.y(value)}%" r={isMeasured ? 2.5 : 5} />
		{/each}
	</svg>
{/snippet}

<div
	class="chart"
	role="img"
	aria-label="{amount(goal.reached ?? 0)} now, after {count} {isMeasured
		? 'with a measurement'
		: 'with a change'}, towards {amount(goal.target)}. The table below has them all."
>
	<div class="values">
		{#each ticks as tick (tick)}
			<span style:top="{place.y(tick)}%">{tickName(tick)}</span>
		{/each}
	</div>
	<div
		class="plot"
		role="presentation"
		onpointermove={point}
		onpointerdown={point}
		onpointerleave={() => (read = undefined)}
	>
		{#if isMeasured}{@render points()}{/if}
		<svg viewBox="0 0 100 100" preserveAspectRatio="none">
			{#each ticks as tick (tick)}
				<path class="grid" d="M0 {place.y(tick)}H100" />
			{/each}
			{#if goal.dueDay}
				<path
					class="even"
					d="M0 {place.y(start)}L{place.x(goal.dueDay)} {place.y(goal.target)}H{place.x(last)}"
				/>
			{/if}
			<path class="line" d={line} />
			{#if read}
				<path class="read" d="M{place.x(read.day)} 0V100" />
			{/if}
		</svg>
		{#if !isMeasured}{@render points()}{/if}
		{#if goal.dueDay}
			<i style:left="{place.x(goal.dueDay)}%" style:top="{place.y(goal.target)}%"></i>
		{/if}
		{#if read}
			<span class="tip" style:--x="{place.x(read.day)}%">
				{formatShortDay(read.day)}: {amount(read.value)}
				({isMeasured ? `average ${amount(read.other)}` : change(read.other)})
			</span>
		{/if}
	</div>
	<div class="days">
		{#each dayMarks(goal.startDay, last) as { day, name }, i (i)}
			<span class={{ end: place.x(day) > 90 }} style:--x="{place.x(day)}%">{name}</span>
		{/each}
	</div>
</div>
<small>
	{isMeasured
		? 'The points are what you measured, and the line is the average of 7 days.'
		: 'The line is your total.'}{goal.dueDay ? ' The dashes are an even pace.' : ''}
</small>
<details>
	<summary>All days as a table</summary>
	<table>
		<thead>
			<tr>
				<th scope="col">Day</th>
				<th scope="col">{isMeasured ? 'Measured' : 'Change'}</th>
				<th scope="col">{isMeasured ? '7-day average' : 'Total'}</th>
			</tr>
		</thead>
		<tbody>
			{#each days.toReversed() as { day, value, other } (day)}
				<tr>
					<th scope="row">{formatNear(day, today)}</th>
					<td>{isMeasured ? amount(value) : change(other)}</td>
					<td>{amount(isMeasured ? other : value)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</details>

<style>
	.chart {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: 10px;
		margin: 18px 0 8px;
		color: var(--mute);
		font-size: 13px;
		line-height: 1;
	}

	.values {
		position: relative;
		width: 48px;
	}

	.values span {
		position: absolute;
		right: 0;
		translate: 0 -50%;
		white-space: nowrap;
	}

	.plot {
		position: relative;
		height: 210px;
		touch-action: pan-y;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	path {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.grid {
		stroke: var(--line);
	}

	.even {
		stroke: var(--edge);
		stroke-width: 1.5;
		stroke-dasharray: 4 5;
	}

	.line {
		stroke: var(--accent);
		stroke-width: 2.5;
	}

	.points {
		position: absolute;
		inset: 0;
	}

	circle {
		fill: var(--accent);
		stroke: var(--bg);
		stroke-width: 2;
	}

	/* What was measured is behind the line of the averages. */
	.points:first-child circle {
		fill: var(--edge);
		stroke: none;
	}

	.points:first-child + svg {
		position: relative;
	}

	.read {
		stroke: var(--ink);
	}

	/* The target, on its day. */
	i {
		position: absolute;
		width: 10px;
		height: 10px;
		border: 2px solid var(--accent);
		background: var(--bg);
		translate: -50% -50%;
		rotate: 45deg;
	}

	/* Moved back by the same share of its own width, so it never sticks out. */
	.tip {
		position: absolute;
		bottom: 100%;
		left: var(--x);
		translate: calc(-1 * var(--x));
		z-index: 1;
		padding: 8px 10px;
		border-radius: var(--radius);
		background: var(--ink);
		color: var(--bg);
		font-size: 14px;
		white-space: nowrap;
		pointer-events: none;
	}

	.days {
		position: relative;
		grid-column: 2;
		height: 24px;
	}

	.days span {
		position: absolute;
		bottom: 0;
		left: var(--x);
	}

	.days .end {
		translate: -100%;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	:is(th, td) {
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
		text-align: right;
	}

	th:first-child {
		font-weight: 400;
		text-align: left;
	}

	thead th,
	thead th:first-child {
		font-weight: 600;
	}
</style>
