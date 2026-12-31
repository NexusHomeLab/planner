<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatWeekday } from '#lib/format.ts';
	import { pillarOf, type HabitOnDay } from '#lib/habit.ts';
	import Temple from '#lib/Temple.svelte';
	import { mostInUse } from '#lib/tracker.ts';
	import Top from './Top.svelte';

	/** The day with a pillar for each habit. A pillar leads to the page of its habit. */
	interface Props {
		data: {
			day: string;
			today: string;
			dayBefore: string | null;
			dayAfter: string | null;
			habits: HabitOnDay[];
		};
		/** The habit that's open. */
		open?: number;
		missing?: number;
	}
	let { data, open, missing }: Props = $props();

	const isToday = $derived(data.day === data.today);
	const pillars = $derived(
		data.habits.map((habit) => ({
			...pillarOf(habit, isToday),
			href: `${resolve('/habits/[id]', { id: `${habit.id}` })}${isToday ? '' : `?day=${data.day}`}#habit`
		}))
	);
	const doneCount = $derived(pillars.filter(({ done }) => done).length);
</script>

<Top
	title={formatWeekday(data.day)}
	view="day"
	day={data.day}
	today={data.today}
	before={data.dayBefore}
	after={data.dayAfter}
	summary={pillars.length
		? `${doneCount} of ${pillars.length} ${pillars.length === 1 ? 'habit is' : 'habits are'} done`
		: undefined}
	{missing}
>
	<!-- Another day is another temple, so nothing moves when going there. -->
	{#key data.day}
		<Temple
			pillars={pillars.slice(0, mostInUse.at_least)}
			finished={pillars.length > 0 && doneCount === pillars.length}
			{open}
		>
			{#snippet empty()}
				{#if isToday}
					<a href={resolve('/trackers?kind=habit')} class="add">Add your first habit</a>
				{/if}
			{/snippet}
		</Temple>
	{/key}
</Top>

<style>
	.add {
		display: inline-grid;
		min-height: 44px;
		align-items: center;
		color: inherit;
		font-weight: 600;
		text-underline-offset: 4px;
	}
</style>
