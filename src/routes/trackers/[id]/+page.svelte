<script lang="ts">
	import DateField from '#lib/DateField.svelte';
	import { enhance } from '$app/forms';
	import RequestId from '#lib/RequestId.svelte';
	import AreaField from '#lib/AreaField.svelte';
	import { describe, formatDay, formatNear } from '#lib/format.ts';
	import { countsSteps, targetOn } from '#lib/tracker.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const tracker = $derived(data.tracker);
	const onlySteps = $derived(countsSteps(tracker));
	const weeklyHabit = $derived(tracker.rule === 'at_least' && tracker.period === 'week');
</script>

<svelte:head>
	<title>{tracker.name} · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>{tracker.name}</h1>
	<p>
		{describe(tracker, data.today)}, since {formatDay(tracker.startDay)}.
		{tracker.archivedDay ? `Archived on ${formatDay(tracker.archivedDay)}.` : ''}
	</p>

	{#if form?.message}
		<p class="notice" role="alert">{form.message}</p>
	{/if}

	<form method="POST" action="?/save" class="fields" {@attach enhance()}>
		<RequestId />
		<div class="wide">
			<label for="name">Name</label>
			<input id="name" name="name" maxlength="30" value={tracker.name} required />
		</div>
		<div>
			<label for="amount">
				{weeklyHabit
					? 'Days a week'
					: onlySteps
						? 'Amount (optional)'
						: tracker.start === null
							? 'Amount'
							: 'Target'}
			</label>
			<input
				id="amount"
				name="amount"
				type="number"
				inputmode="decimal"
				min="0.01"
				step="any"
				value={onlySteps ? null : targetOn(tracker, data.today)}
				required={!onlySteps}
			/>
		</div>
		{#if tracker.start !== null}
			<div>
				<label for="start">Starts at</label>
				<input
					id="start"
					name="start"
					type="number"
					inputmode="decimal"
					min="0"
					step="any"
					value={tracker.start}
					required
				/>
			</div>
		{/if}
		{#if !weeklyHabit}
			<div>
				<label for="unit">Unit</label>
				<input id="unit" name="unit" maxlength="14" value={tracker.unit} />
			</div>
		{/if}
		{#if onlySteps}
			<small class="wide">With an amount, that’s what counts, and the steps are a checklist.</small>
		{:else}
			<label class="check wide">
				<input type="checkbox" name="everyDay" aria-describedby="every-day" />
				Use this amount for earlier days too
			</label>
			<small id="every-day" class="wide">
				Otherwise a new amount counts from today, and earlier days keep theirs.
			</small>
		{/if}
		{#if tracker.rule === 'reach'}
			<div>
				<label for="dueDay">By (optional)</label>
				<DateField today={data.today} id="dueDay" name="dueDay" value={tracker.dueDay} />
			</div>
			<AreaField areas={data.areas} value={tracker.area} />
		{/if}
		{#if tracker.rule === 'under'}
			<label class="check wide">
				<input type="checkbox" name="missingIsZero" checked={tracker.missingIsZero} />
				Count days without an entry as zero
			</label>
		{/if}
		{#if tracker.steps.length}
			<fieldset class="wide">
				<legend>Steps</legend>
				{#each tracker.steps as step, index (step.id)}
					{const isLast = $derived(index === tracker.steps.length - 1)}
					<div class="step">
						<input
							name="step-{step.id}"
							aria-label="Step {index + 1}{step.finishedDay ? ', finished' : ''}"
							maxlength="60"
							value={step.name}
							required={step.finishedDay !== null}
						/>
						<!-- The last step has the due day, and a date that has passed stays. -->
						{#if step.dueDay && !step.finishedDay && step.dueDay >= data.today && !isLast}
							<DateField
								today={data.today}
								name="day-{step.id}"
								aria-label="Date of step {index + 1}"
								min={data.today}
								value={step.dueDay}
								required
							/>
						{:else if step.dueDay}
							<small>By {formatNear(step.dueDay, data.today)}</small>
						{/if}
					</div>
				{/each}
				<small>
					Empty a step to remove it. Finished steps stay.{onlySteps && tracker.dueDay
						? ' The last one is due on the day above.'
						: ''}
				</small>
			</fieldset>
		{/if}
		{#if tracker.rule === 'reach'}
			<div class="wide">
				<label for="steps">{tracker.steps.length ? 'More steps' : 'Steps'}, one per line</label>
				<textarea id="steps" name="steps" rows="2"></textarea>
			</div>
		{/if}
		<button class="button">Save</button>
	</form>
</main>

<style>
	p {
		margin: 0;
	}

	fieldset {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.step {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 160px;
		gap: 8px;
		align-items: center;
	}

	legend {
		margin-bottom: 6px;
		padding: 0;
		font-weight: 600;
	}
</style>
