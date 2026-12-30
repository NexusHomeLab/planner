<script lang="ts">
	import {
		formatAmount,
		formatAverage,
		formatPart,
		formatShortAmount,
		formatWeek,
		formatWeekday
	} from '#lib/format.ts';
	import Temple from '#lib/Temple.svelte';
	import { mostInUse } from '#lib/tracker.ts';
	import type { WeekDay } from '#lib/week.ts';
	import Top from '../Top.svelte';
	import type { PageProps } from './$types';
	import WeekRow from './WeekRow.svelte';

	let { data }: PageProps = $props();

	const isThisWeek = $derived(data.days.includes(data.today));
	const which = $derived(isThisWeek ? 'this' : 'that');
	const pillars = $derived(
		data.habits.map(({ id, name, done, target, weekly }) => ({
			...{ id, name, target: `week-${id}` },
			text: weekly ? `${done} of ${target} ${which} week` : daysOf(done, target),
			share: weekly ? done / target : done / 7,
			done: weekly ? done >= target : done === 7
		}))
	);
	const logged = $derived(data.moods.filter((mood) => mood !== null));

	const daysOf = (done: number, target: number) =>
		`${done} of ${target} ${target === 1 ? 'day' : 'days'}`;

	function habitDetail(habit: PageProps['data']['habits'][number]): string {
		const days = daysOf(habit.done, habit.target);
		return habit.hasAmount && habit.average !== null
			? `${days}, ${formatAverage(habit.average, habit.unit)} on average`
			: days;
	}

	function budgetDetail(budget: PageProps['data']['budgets'][number]): string {
		const { unit, period, used, limit, inWeek } = budget;
		return period === 'day'
			? `Under ${formatAmount(limit, unit)} a day, ${formatAmount(inWeek, unit)} in total`
			: `${formatAmount(used, unit)} of ${formatAmount(limit, unit)} ${which} ${period}`;
	}

	const words = { met: 'met', unmet: 'not met', none: 'nothing logged', later: 'still to come' };
	/** What a screen reader says for a day, in place of the colour. */
	function spoken({ day, state, amount }: WeekDay, unit: string | null): string {
		const what =
			state === 'unused'
				? 'not in use'
				: amount !== null && unit !== null
					? `${formatAmount(amount, unit)}, ${words[state]}`
					: words[state];
		return `${formatWeekday(day)}: ${what}`;
	}
</script>

<svelte:head>
	<title>{isThisWeek ? 'This week' : formatWeek(data.days[0], data.days[6])} · Pillar</title>
</svelte:head>

<Top
	title={formatWeek(data.days[0], data.days[6])}
	view="week"
	day={data.day}
	today={data.today}
	before={data.weekBefore}
	after={data.weekAfter}
	summary={pillars.length ? 'Each stone is a day the habit was done.' : undefined}
>
	{#key data.days[0]}
		<Temple
			pillars={pillars.slice(0, mostInUse.at_least)}
			finished={pillars.length > 0 && pillars.every(({ done }) => done)}
			stones={7}
		/>
	{/key}
</Top>

{#snippet dayBox(box: WeekDay, unit: string | null)}
	<li class={box.state}>
		<span aria-hidden="true">
			{#if box.state === 'none'}
				–
			{:else if box.amount !== null}
				{box.state === 'met' && unit === null ? '✓' : formatShortAmount(box.amount, unit ?? '')}
			{/if}
		</span>
		<span class="spoken">{spoken(box, unit)}</span>
	</li>
{/snippet}

<main class="page">
	<div class="names" aria-hidden="true">
		<span></span>
		<div class="week">
			{#each data.days as day (day)}
				<small class={{ today: day === data.today }}>{formatPart(day, day, 'day')}</small>
			{/each}
		</div>
	</div>

	{#if data.habits.length}
		<div>
			<h2>Habits</h2>
			{#each data.habits as habit (habit.id)}
				<WeekRow id="week-{habit.id}" name={habit.name} detail={habitDetail(habit)}>
					{#each habit.byDay as box (box.day)}
						{@render dayBox(box, habit.hasAmount ? habit.unit : null)}
					{/each}
				</WeekRow>
			{/each}
		</div>
	{/if}
	{#if data.budgets.length}
		<div>
			<h2>Budgets</h2>
			{#each data.budgets as budget (budget.id)}
				<WeekRow name={budget.name} detail={budgetDetail(budget)}>
					{#each budget.byDay as box (box.day)}{@render dayBox(box, budget.unit)}{/each}
				</WeekRow>
			{/each}
		</div>
	{/if}
	<div>
		<h2>Mood</h2>
		<WeekRow
			name="Score"
			detail={logged.length
				? `${formatAverage(logged.reduce((sum, mood) => sum + mood, 0) / logged.length, '')} on average`
				: 'Nothing logged'}
		>
			{#each data.moods as mood, i (data.days[i])}
				{const later = $derived(data.days[i] > data.today)}
				<li
					class={{ none: mood === null && !later, later, met: mood !== null }}
					style:background={mood === null ? undefined : `var(--score-${mood})`}
					style:color={mood === null ? undefined : `var(--on-score-${mood})`}
				>
					<span aria-hidden="true">{mood ?? (later ? '' : '–')}</span>
					<span class="spoken">
						{formatWeekday(data.days[i])}: {mood ?? (later ? words.later : words.none)}
					</span>
				</li>
			{/each}
		</WeekRow>
	</div>
	<p><small>Green days met the target. A dash means that nothing was logged.</small></p>
</main>

<style>
	/* The names of the days are next to the first heading. */
	.names {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
		gap: 0 24px;
		margin-bottom: -48px;
	}

	.names small {
		text-align: center;
	}

	.today {
		color: var(--ink);
		font-weight: 700;
	}

	main > div + div {
		margin-top: 20px;
	}

	main > .names + div {
		margin: 0;
	}

	main :global(.week) {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		position: relative;
		display: grid;
		height: 44px;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 2px;
		background: var(--field);
		font-size: 15px;
		font-weight: 600;
	}

	.met {
		border-color: transparent;
		background: var(--good-soft);
	}

	.none {
		background: none;
		color: var(--mute);
	}

	.later {
		border-style: dashed;
		background: none;
	}

	.unused {
		border-color: transparent;
		background: none;
	}

	.spoken {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	p {
		margin: 0;
	}

	@media (max-width: 820px) {
		.names {
			grid-template-columns: minmax(0, 1fr);
			margin-bottom: 0;
		}

		.names > span {
			display: none;
		}

		li {
			font-size: 13.5px;
		}
	}
</style>
