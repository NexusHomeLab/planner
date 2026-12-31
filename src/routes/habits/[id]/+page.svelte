<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatNear } from '#lib/format.ts';
	import Toast from '#lib/Toast.svelte';
	import HabitLog from '../../HabitLog.svelte';
	import HabitsTop from '../../HabitsTop.svelte';
	import UndoEntry from '../../UndoEntry.svelte';
	import Grid from './Grid.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isToday = $derived(data.day === data.today);
	/** Keeps a past day in the address after saving. Today isn't in it, or it would still be there tomorrow. */
	const keepDay = $derived(isToday ? '' : `&day=${data.day}`);
	const habit = $derived(data.habit);
	const best = $derived(habit.streaks.best);
	const units = (count: number) => (habit.weekly ? 'week' : 'day') + (count === 1 ? '' : 's');
	const near = (day: string) => formatNear(day, data.today);
</script>

<svelte:head>
	<title>{habit.name} · Pillar</title>
</svelte:head>

<HabitsTop {data} open={habit.id} />

<main class="page" id="habit" tabindex="-1">
	<div class="title">
		<div>
			<h2>{habit.name}</h2>
			<small>{habit.says}</small>
		</div>
		<div class="log">
			<!-- The habit and the day are in the key, so a number typed for one doesn't move to another. -->
			{#key `${data.day} ${habit.id}`}
				<div class={['control', { short: !habit.hasAmount }]}>
					<HabitLog {habit} day={data.day} {keepDay} />
				</div>
			{/key}
			<a href={isToday ? resolve('/') : resolve(`/?day=${data.day}`)} class="pill">
				Back to {isToday ? 'today' : 'that day'}
			</a>
		</div>
	</div>

	<dl>
		<div>
			<dt>Current streak</dt>
			<dd><strong>{habit.streaks.current}</strong> {units(habit.streaks.current)}</dd>
		</div>
		<div>
			<dt>Best streak</dt>
			<dd>
				<strong>{best?.length ?? 0}</strong>
				{units(best?.length ?? 0)}
				{#if best}
					<small>
						{near(best.first)}{best.first === best.last ? '' : ` to ${near(best.last)}`}
					</small>
				{/if}
			</dd>
		</div>
		<div>
			<dt>Done</dt>
			<dd>
				<strong>{habit.daysDone}</strong>
				{habit.daysDone === 1 ? 'day' : 'days'}
				<small>since {near(habit.startDay)}</small>
			</dd>
		</div>
		<div>
			{#if habit.weeksMet}
				<dt>Weeks met</dt>
				<dd>
					<strong>{habit.weeksMet.met}</strong> of {habit.weeksMet.of}
					<small>in the past year</small>
				</dd>
			{:else}
				<dt>Share of days</dt>
				<dd>
					<strong>{Math.round((habit.share ?? 0) * 100)}%</strong>
					<small>in the past year</small>
				</dd>
			{/if}
		</div>
	</dl>

	{#key habit.id}<Grid {data} />{/key}
</main>

<Toast message={form?.message}>
	{#if form && 'undo' in form && form.undo}<UndoEntry change={form.undo} {keepDay} />{/if}
</Toast>

<style>
	main {
		scroll-margin-top: 8px;
	}

	main:focus {
		outline: none;
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 24px;
		align-items: center;
		justify-content: space-between;
	}

	.title > div:first-child {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.title h2 {
		font-size: clamp(30px, 3.6vw, 40px);
	}

	.log {
		display: flex;
		gap: 10px;
		align-items: start;
	}

	.control {
		width: 250px;
	}

	.control.short {
		width: 140px;
	}

	dl {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 20px 36px;
		margin: 8px 0 14px;
	}

	dt {
		font-weight: 600;
	}

	dd {
		margin: 4px 0 0;
	}

	strong {
		margin-right: 2px;
		font: 400 40px/1.1 var(--head);
	}

	dd small {
		display: block;
	}

	@media (max-width: 760px) {
		.log {
			gap: 8px;
			width: 100%;
		}

		.control,
		.control.short {
			flex: 1;
			width: auto;
			min-width: 0;
		}

		/* Leaves room for a unit such as glasses. */
		.control :global(form:has(.field)) {
			grid-template-columns: minmax(0, 1fr) 60px;
		}

		dl {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			margin: 2px 0 6px;
		}
	}
</style>
