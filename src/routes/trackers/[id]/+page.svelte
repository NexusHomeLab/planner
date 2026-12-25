<script lang="ts">
	import { enhance } from '$app/forms';
	import { describe, formatDay } from '#lib/format.ts';
	import { targetOn } from '#lib/tracker.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const tracker = $derived(data.tracker);
	const finished = $derived(tracker.steps.filter((step) => step.finishedDay).length);
	/** What's gone after deleting it. */
	const lost = $derived([
		...(data.daysLogged
			? [`${data.daysLogged} logged ${data.daysLogged === 1 ? 'day' : 'days'}`]
			: []),
		...(finished ? [`${finished} finished ${finished === 1 ? 'step' : 'steps'}`] : [])
	]);
	const weeklyHabit = $derived(tracker.rule === 'at_least' && tracker.period === 'week');
</script>

<svelte:head>
	<title>{tracker.name} · Pillar</title>
</svelte:head>

<main class="page">
	<h1>{tracker.name}</h1>
	<p>{describe(tracker, data.today)}, since {formatDay(tracker.startDay)}.</p>

	{#if form?.message}
		<p class="notice" role="alert">{form.message}</p>
	{/if}

	<form method="POST" action="?/save" class="card fields" {@attach enhance()}>
		<div class="wide">
			<label for="name">Name</label>
			<input id="name" name="name" maxlength="30" value={tracker.name} required />
		</div>
		{#if tracker.steps.length === 0}
			<div>
				<label for="amount">{weeklyHabit ? 'Days a week' : 'Amount'}</label>
				<input
					id="amount"
					name="amount"
					type="number"
					inputmode="decimal"
					min="0.01"
					step="any"
					value={targetOn(tracker, data.today)}
					required
				/>
			</div>
			{#if !weeklyHabit}
				<div>
					<label for="unit">Unit</label>
					<input id="unit" name="unit" maxlength="14" value={tracker.unit} />
				</div>
			{/if}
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
				<input id="dueDay" name="dueDay" type="date" value={tracker.dueDay} />
			</div>
		{/if}
		{#if tracker.rule === 'under'}
			<label class="check wide">
				<input type="checkbox" name="missingIsZero" checked={tracker.missingIsZero} />
				Count days without an entry as zero
			</label>
		{/if}
		{#if tracker.steps.length > 0}
			<fieldset class="wide">
				<legend>Steps</legend>
				{#each tracker.steps as step, index (step.id)}
					<input
						name="step-{step.id}"
						aria-label="Step {index + 1}{step.finishedDay ? ', finished' : ''}"
						maxlength="60"
						value={step.name}
						required={step.finishedDay !== null}
					/>
				{/each}
				<small>Empty a step to remove it. Finished steps stay.</small>
			</fieldset>
			<div class="wide">
				<label for="steps">More steps, one per line</label>
				<textarea id="steps" name="steps" rows="2"></textarea>
			</div>
		{/if}
		<button class="button">Save</button>
	</form>

	<section class="card">
		{#if tracker.archivedDay}
			<p>Archived on {formatDay(tracker.archivedDay)}. Its history is kept.</p>
			<form method="POST" action="?/restore" {@attach enhance()}>
				<button class="quiet">Bring it back</button>
			</form>
		{:else}
			<p>Archiving hides it and keeps its history. You can bring it back.</p>
			<form method="POST" action="?/archive" {@attach enhance()}>
				<button class="quiet">Archive {tracker.name}</button>
			</form>
		{/if}
		<details>
			<summary>Delete for good</summary>
			<p>
				This deletes {tracker.name}{lost.length ? ` with ${lost.join(' and ')}` : ''}. It can’t be
				undone.
			</p>
			<form method="POST" action="?/delete" {@attach enhance()}>
				<button class="button">Delete {tracker.name}</button>
			</form>
		</details>
	</section>
</main>

<style>
	p {
		margin: 0;
	}

	details {
		margin-top: 8px;
	}

	summary {
		min-height: 44px;
		align-content: center;
		font-weight: 600;
		cursor: pointer;
	}

	details p {
		margin-bottom: 12px;
		overflow-wrap: anywhere;
	}

	fieldset {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 6px;
		padding: 0;
		font-weight: 600;
	}
</style>
