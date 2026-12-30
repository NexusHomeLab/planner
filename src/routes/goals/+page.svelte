<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatAmount, formatNear } from '#lib/format.ts';
	import PictureLink from '#lib/PictureLink.svelte';
	import Toast from '#lib/Toast.svelte';
	import EditLink from '../EditLink.svelte';
	import Top from '../Top.svelte';
	import type { PageProps } from './$types';
	import Picture from './Picture.svelte';
	import Reached from './Reached.svelte';
	import Rebuild from './Rebuild.svelte';
	import Sky from './Sky.svelte';
	import StepRow from './StepRow.svelte';
	import TotalSoFar from './TotalSoFar.svelte';

	let { data, form }: PageProps = $props();

	type Goal = PageProps['data']['goals'][number];

	const summary = $derived.by(() => {
		const fallen = data.goals.filter((goal) => goal.fell).length;
		const underWay = data.goals.filter((goal) => !goal.fell && !goal.isReached).length;
		const reached = data.areas.reduce((sum, { stars }) => sum + stars.length, 0);
		return [
			`${underWay || 'None'} under way`,
			...(fallen ? [`${fallen} fallen`] : []),
			...(reached ? [`${reached} reached`] : [])
		].join(', ');
	});

	const fellOn = (day: string) => `Fell on ${formatNear(day, data.today)}`;

	/** `1 of 4 steps, 1 late` or `$450 of $900`. */
	function amounts({ reached, target, unit, steps, late }: Goal): string {
		if (steps.length) {
			return `${reached} of ${target} ${target === 1 ? 'step' : 'steps'}${late ? `, ${late} late` : ''}`;
		}
		return `${formatAmount(reached, unit === '$' ? unit : '')} of ${formatAmount(target, unit)}`;
	}

	function due({ dueDay, daysLeft }: Goal): string {
		if (dueDay === null || daysLeft === null) return '';
		const days = `${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'day' : 'days'}`;
		const by = formatNear(dueDay, data.today);
		if (daysLeft === 0) return ` By ${by}, which is today.`;
		return daysLeft > 0 ? ` By ${by}, ${days} left.` : ` Was due on ${by}, ${days} ago.`;
	}
</script>

<svelte:head>
	<title>Goals · Pillar</title>
</svelte:head>

<Top
	title="Goals"
	view="goals"
	day={data.today}
	today={data.today}
	fromWeek={data.fromWeek}
	{summary}
>
	{#if data.areas.length}
		<Sky areas={data.areas} wide />
		<Sky areas={data.areas} wide={false} />
	{/if}
	{#if data.goals.length}
		<ul>
			{#each data.goals as goal (goal.id)}
				<li>
					<Picture {goal} wide />
					<Picture {goal} wide={false} />
					<PictureLink
						name={goal.name}
						text={goal.fell ? fellOn(goal.fell) : amounts(goal)}
						done={goal.isReached}
						target="goal-{goal.id}"
					/>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">
			<a href={resolve('/trackers?kind=goal')} class="add">
				{data.areas.length ? 'Add a goal' : 'Add your first goal'}
			</a>
		</p>
	{/if}
</Top>

<main class="page">
	{#each data.goals as goal (goal.id)}
		<section id="goal-{goal.id}" tabindex="-1" aria-labelledby="name-{goal.id}">
			<div class="name">
				<h2 id="name-{goal.id}">{goal.name}</h2>
				<EditLink id={goal.id} name={goal.name} />
			</div>
			{#if goal.fell}
				<p>
					{fellOn(goal.fell)}. {goal.reached} of {goal.target}
					{goal.target === 1 ? 'step was' : 'steps were'} done, and they’re kept.
				</p>
				<Rebuild {goal} day={data.today} />
			{:else}
				{#if goal.isReached}
					<p>Reached today. It’s a star under {goal.area || 'Other'} now.</p>
				{:else}
					<p>{amounts(goal)}.{due(goal)}</p>
				{/if}
				{#each goal.steps as step (step.id)}
					<StepRow {step} day={data.today} />
				{:else}
					<TotalSoFar {goal} day={data.today} />
				{/each}
			{/if}
		</section>
	{/each}
</main>

{#if data.areas.length}<Reached areas={data.areas} today={data.today} />{/if}

<Toast message={form?.message}>
	{#if form && 'undo' in form && form.undo}
		<form method="POST" action="?/undo" {@attach enhance()}>
			<input type="hidden" name="day" value={form.undo.day} />
			<input type="hidden" name="tracker" value={form.undo.trackerId} />
			<input type="hidden" name="before" value={form.undo.before ?? ''} />
			<input type="hidden" name="after" value={form.undo.after ?? ''} />
			<input type="hidden" name="corrected" value={form.undo.corrected} />
			<button class="quiet">Undo</button>
		</form>
	{/if}
</Toast>

<style>
	ul {
		display: flex;
		max-width: 1000px;
		margin: auto;
		padding: 18px 28px 14px;
		justify-content: center;
		list-style: none;
	}

	li {
		display: grid;
		flex: 0 1 314px;
		min-width: 0;
		gap: 8px;
	}

	.empty {
		padding: 30px 0;
		color: inherit;
		text-align: center;
	}

	main {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
		gap: 48px 44px;
		align-items: start;
	}

	section {
		max-width: 520px;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.name {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	p {
		margin: 0 0 6px;
		color: var(--mute);
	}

	.add {
		display: inline-grid;
		min-height: 44px;
		align-items: center;
		color: inherit;
		font-weight: 600;
		text-underline-offset: 4px;
	}

	@media (max-width: 760px) {
		ul {
			padding-inline: 8px;
		}

		li {
			flex-basis: 150px;
		}
	}
</style>
