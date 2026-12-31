<script lang="ts">
	import { formatAmount, formatNear, formatShortAmount, formatShortDay } from '#lib/format.ts';
	import { dayMarks, placesIn, scale } from '#lib/goal-chart.ts';
	import type { PageData } from './$types';

	/** How the total of a goal grew: a step for each check-in, and dashes for an even pace up to the due day. */
	let { goal, today }: { goal: PageData['goals'][number]; today: string } = $props();

	const last = $derived(goal.dueDay && goal.dueDay > today ? goal.dueDay : today);
	const totals = $derived(goal.checkIns.map(({ total }) => total));
	const ticks = $derived(scale(Math.min(0, ...totals), Math.max(goal.target, ...totals)));
	const place = $derived(placesIn(goal.startDay, last, ticks));
	const line = $derived(
		`M0 ${place.y(0)}` +
			goal.checkIns.map(({ day, total }) => `H${place.x(day)}V${place.y(total)}`).join('') +
			`H${place.x(today)}`
	);
	/** Lines without a length, which are round because of their ends. */
	const points = $derived(
		goal.checkIns.map(({ day, total }) => `M${place.x(day)} ${place.y(total)}h0`).join('')
	);

	const amount = (value: number) => formatAmount(value, goal.unit);
	const change = (value: number) => `${value < 0 ? '−' : '+'}${amount(Math.abs(value))}`;

	/** The check-in closest to the mouse or finger. */
	let read = $state<PageData['goals'][number]['checkIns'][number]>();
	function point(event: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const at = ((event.clientX - left) / width) * 100;
		const distance = ({ day }: { day: string }) => Math.abs(place.x(day) - at);
		read = goal.checkIns.reduce((a, b) => (distance(b) < distance(a) ? b : a));
	}
</script>

<div
	class="chart"
	role="img"
	aria-label="{amount(goal.reached)} now, after {goal.checkIns.length} {goal.checkIns.length === 1
		? 'day'
		: 'days'} with a change, towards {amount(goal.target)}. The table below has them all."
>
	<div class="values">
		{#each ticks as tick (tick)}
			<span style:top="{place.y(tick)}%">{formatShortAmount(tick, goal.unit)}</span>
		{/each}
	</div>
	<div
		class="plot"
		role="presentation"
		onpointermove={point}
		onpointerdown={point}
		onpointerleave={() => (read = undefined)}
	>
		<svg viewBox="0 0 100 100" preserveAspectRatio="none">
			{#each ticks as tick (tick)}
				<path class="grid" d="M0 {place.y(tick)}H100" />
			{/each}
			{#if goal.dueDay}
				<path
					class="even"
					d="M0 {place.y(0)}L{place.x(goal.dueDay)} {place.y(goal.target)}H{place.x(last)}"
				/>
			{/if}
			<path class="line" d={line} />
			<path class="ring" d={points} />
			<path class="point" d={points} />
			{#if read}
				<path class="read" d="M{place.x(read.day)} 0V100" />
			{/if}
		</svg>
		{#if goal.dueDay}
			<i style:left="{place.x(goal.dueDay)}%" style:top="{place.y(goal.target)}%"></i>
		{/if}
		{#if read}
			<span class={['tip', { left: place.x(read.day) > 50 }]} style:--x="{place.x(read.day)}%">
				{formatShortDay(read.day)}: {amount(read.total)} ({change(read.amount)})
			</span>
		{/if}
	</div>
	<div class="days">
		{#each dayMarks(goal.startDay, last) as { day, name }, i (i)}
			<span class={{ end: place.x(day) > 90 }} style:--x="{place.x(day)}%">{name}</span>
		{/each}
	</div>
</div>
<small>The line is your total.{goal.dueDay ? ' The dashes are an even pace.' : ''}</small>
<details>
	<summary>All days as a table</summary>
	<table>
		<thead>
			<tr><th scope="col">Day</th><th scope="col">Change</th><th scope="col">Total</th></tr>
		</thead>
		<tbody>
			{#each goal.checkIns.toReversed() as { day, amount: added, total } (day)}
				<tr>
					<th scope="row">{formatNear(day, today)}</th>
					<td>{change(added)}</td>
					<td>{amount(total)}</td>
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

	.ring {
		stroke: var(--bg);
		stroke-width: 12;
	}

	.point {
		stroke: var(--accent);
		stroke-width: 8;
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

	.tip {
		position: absolute;
		top: 0;
		left: calc(var(--x) + 8px);
		z-index: 1;
		padding: 8px 10px;
		border-radius: var(--radius);
		background: var(--ink);
		color: var(--bg);
		font-size: 14px;
		white-space: nowrap;
		pointer-events: none;
	}

	.tip.left {
		right: calc(100% - var(--x) + 8px);
		left: auto;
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
