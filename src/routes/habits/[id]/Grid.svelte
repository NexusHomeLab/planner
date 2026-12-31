<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays } from '#lib/day.ts';
	import { formatAmount, formatMonths, formatPart, formatWeekday } from '#lib/format.ts';
	import type { GridDay } from '#lib/streak.ts';
	import type { PageData } from './$types';

	/** A year of days: a column for each week, and a colour for how much was logged. */
	let { data }: { data: PageData } = $props();

	const habit = $derived(data.habit);
	const weekdays = $derived(data.weeks[0].days.map(({ day }) => formatPart(day, day, 'day')));
	const used = $derived(
		data.weeks
			.flatMap(({ days }) => days)
			.filter(({ state }) => state !== 'later' && state !== 'unused')
	);
	/** The day that was tapped, pointed at or reached with the arrow keys. */
	let picked = $state<string>();
	const read = $derived(used.find(({ day }) => day === picked));
	/** The tab key goes to one square only, and the arrow keys to the others. */
	const tabStop = $derived((read ?? used.at(-1))?.day);

	/** The month above a week, if it's the first one with that month's name and there's room for it. */
	function monthAbove(i: number): string {
		const month = (i: number) => {
			const sunday = data.weeks[i].days[6].day;
			return formatPart(sunday, sunday, 'month');
		};
		if (i === data.weeks.length - 1) return '';
		if (i === 0) return month(0) === month(2) ? month(0) : '';
		return month(i) === month(i - 1) ? '' : month(i);
	}

	function says({ day, state, amount }: GridDay): string {
		const { unit, hasAmount, weekly } = habit;
		let text = 'nothing logged';
		if (amount !== null) {
			text = state === 'met' ? 'done' : 'not done';
			if (weekly && unit && amount) text = formatAmount(amount, unit);
			else if (hasAmount) text = `${formatAmount(amount, unit)}, ${text}`;
		}
		return `${formatWeekday(day)} ${day.slice(0, 4)}: ${text}`;
	}

	const steps: Record<string, number> = {
		ArrowLeft: -7,
		ArrowRight: 7,
		ArrowUp: -1,
		ArrowDown: 1
	};
	function move(event: KeyboardEvent, day: string) {
		if (!(event.key in steps)) return;
		event.preventDefault();
		document.getElementById(`day-${addDays(day, steps[event.key])}`)?.focus();
	}

	const page = $derived(resolve('/habits/[id]', { id: `${habit.id}` }));
	/** What's added to it for another part of the grid. The newest part has no address of its own. */
	function part(to: string) {
		const query = [
			...(data.day === data.today ? [] : [`day=${data.day}`]),
			...(to === data.today ? [] : [`to=${to}`])
		].join('&');
		return `${query && `?${query}`}#grid`;
	}
</script>

<section id="grid" aria-label="Day by day">
	{#each ['wide', 'narrow'] as const as size (size)}
		{const { first, last, before, after } = $derived(data.pages[size])}
		<div class="nav {size}">
			{#if before}
				<a
					href="{page}{part(before)}"
					class="arrow"
					aria-label="Earlier"
					data-sveltekit-noscroll
					data-sveltekit-keepfocus
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
				</a>
			{/if}
			<h3>{formatMonths(first, last)}</h3>
			{#if after}
				<a
					href="{page}{part(after)}"
					class="arrow after"
					aria-label="Later"
					data-sveltekit-noscroll
					data-sveltekit-keepfocus
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
				</a>
			{/if}
		</div>
	{/each}

	<div class={['calendar', { weekly: habit.weekly }]}>
		<div class="side" aria-hidden="true">
			<span></span>
			{#each weekdays as weekday, i (weekday)}<span>{i % 2 ? '' : weekday}</span>{/each}
		</div>
		<div class="weeks" role="group" aria-label="Days. The arrow keys go from one to another.">
			{#each data.weeks as { days, met }, i (days[0].day)}
				<div class="week">
					<span class="month" aria-hidden="true">{monthAbove(i)}</span>
					{#each days as box (box.day)}
						{#if box.state === 'later' || box.state === 'unused'}
							<i></i>
						{:else}
							<button
								id="day-{box.day}"
								type="button"
								class={{ none: box.state === 'none', shown: box.day === data.day }}
								style:--shade="{box.share === 1 ? 100 : Math.round(12 + box.share * 42)}%"
								tabindex={box.day === tabStop ? 0 : -1}
								aria-label={says(box)}
								onfocus={() => (picked = box.day)}
								onclick={() => (picked = box.day)}
								onpointerenter={() => (picked = box.day)}
								onkeydown={(event) => move(event, box.day)}
							></button>
						{/if}
					{/each}
					{#if habit.weekly}
						<span class={{ met }}>
							{#if met}<span class="hidden">The week met its target.</span>{/if}
						</span>
					{/if}
				</div>
			{/each}
		</div>
		<ul class="side shares" aria-label="Done since it started, by day of the week">
			<li aria-hidden="true">Done</li>
			{#each habit.byWeekday as share, i (i)}
				<li>
					<span class="hidden">{weekdays[i]}</span>
					{share === null ? '–' : `${Math.round(share * 100)}%`}
				</li>
			{/each}
		</ul>
	</div>

	<div class="under">
		<p aria-hidden="true">{read ? says(read) : 'Tap a square to read the day.'}</p>
		<div class="key" aria-hidden="true">
			<small><i></i>Done</small>
			{#if habit.hasAmount}<small><i class="partly"></i>Part of the target</small>{/if}
			<small><i class="none"></i>Nothing logged</small>
			{#if habit.weekly}<small><i class="met"></i>Week that met its target</small>{/if}
		</div>
	</div>
</section>

<style>
	section {
		scroll-margin-top: 20px;
	}

	.nav {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		min-height: 44px;
		margin-bottom: 8px;
	}

	.nav.narrow {
		display: none;
	}

	h3 {
		grid-row: 1;
		grid-column: 2;
		font-size: 22px;
		text-align: center;
	}

	.after {
		grid-column: 3;
	}

	/* The sides have the same rows as the weeks, so they line up with the squares. */
	.calendar {
		--rows: 22px repeat(7, 1fr);
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr) 42px;
		gap: 8px;
		color: var(--mute);
		font-size: 13px;
	}

	.weekly {
		--rows: 22px repeat(7, 1fr) 6px;
	}

	.side,
	.week {
		display: grid;
		grid-template-rows: var(--rows);
		gap: 3px;
	}

	.side {
		align-items: center;
		margin: 0;
		padding: 0;
		line-height: 1;
		list-style: none;
	}

	.side > :first-child {
		align-self: start;
		line-height: 1.4;
	}

	.shares {
		text-align: right;
	}

	.shares li:not(:first-child) {
		color: var(--ink);
		font-weight: 600;
	}

	.weeks {
		display: flex;
		gap: 3px;
	}

	.week {
		flex: 1 1 0;
		min-width: 0;
	}

	.month {
		width: 0;
		line-height: 1.4;
		white-space: nowrap;
	}

	.week > :is(button, i) {
		align-self: center;
		width: 100%;
		aspect-ratio: 1;
		min-height: 0;
		padding: 0;
	}

	button {
		position: relative;
		border-radius: 2px;
		background: color-mix(in srgb, var(--accent) var(--shade), var(--bg));
	}

	button.none {
		background: none;
		box-shadow: inset 0 0 0 1px var(--line);
	}

	button.shown {
		outline: 2px solid var(--ink);
		outline-offset: 1px;
	}

	button:is(:hover, :focus) {
		z-index: 1;
		outline: 2px solid var(--ink);
	}

	.week > .met,
	.key .met {
		align-self: end;
		height: 3px;
		border-radius: 2px;
		background: var(--ink);
	}

	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.under {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		justify-content: space-between;
		margin-top: 16px;
	}

	p {
		min-height: 24px;
		margin: 0;
		font-weight: 600;
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 18px;
	}

	.key small {
		display: flex;
		gap: 6px;
		align-items: center;
	}

	.key i {
		width: 13px;
		height: 13px;
		border-radius: 2px;
		background: var(--accent);
	}

	.key .partly {
		background: color-mix(in srgb, var(--accent) 38%, var(--bg));
	}

	.key .none {
		background: none;
		box-shadow: inset 0 0 0 1px var(--edge);
	}

	.key .met {
		align-self: center;
	}

	@media (max-width: 760px) {
		h3 {
			font-size: 19px;
		}

		.nav.wide {
			display: none;
		}

		.nav.narrow {
			display: grid;
		}

		/* The last 22 of 53 weeks. */
		.week:nth-child(-n + 31) {
			display: none;
		}
	}
</style>
