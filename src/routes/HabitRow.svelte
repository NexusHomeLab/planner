<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatAmount } from '#lib/format.ts';
	import EditLink from './EditLink.svelte';
	import HabitLog from './HabitLog.svelte';
	import LogRow from './LogRow.svelte';
	import type { LayoutData as PageData } from './(today)/$types';

	/** A habit that's done or not takes one tap. One with an amount has a field for the day's total. */
	interface Props {
		habit: PageData['habits'][number];
		day: string;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay: string;
	}
	let { habit, day, keepDay }: Props = $props();

	const status = $derived.by(() => {
		if (habit.weekly) return `${habit.doneThisWeek} of ${habit.target} days this week`;
		if (!habit.hasAmount) return habit.done ? 'Done' : 'Not yet';
		const target = formatAmount(habit.target, habit.unit);
		if (habit.amount === null) return `At least ${target}`;
		const unit = habit.unit === '$' || habit.unit === 'min' ? habit.unit : '';
		return `${formatAmount(habit.amount, unit)} of ${target}${habit.done ? ', done' : ''}`;
	});
</script>

<div class="habit">
	<LogRow>
		<div>
			<!-- On an earlier day it stays there. -->
			<a
				href="{resolve('/(today)/habits/[id]', { id: `${habit.id}` })}{keepDay.replace('&', '?')}"
				data-sveltekit-reset="false"
			>
				{habit.name}
			</a>
			<small class={{ met: habit.done }}>{status}</small>
			{#if habit.source}<small>{habit.source}</small>{/if}
		</div>
		<EditLink id={habit.id} name={habit.name} />
		{#snippet control()}
			<HabitLog {habit} {day} {keepDay} />
		{/snippet}
	</LogRow>
</div>

<style>
	.habit {
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}

	a {
		display: inline-block;
		padding: 4px 0;
		color: inherit;
		font-size: 17px;
		font-weight: 600;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	.met {
		color: var(--good);
		font-weight: 600;
	}

	small {
		display: block;
	}
</style>
