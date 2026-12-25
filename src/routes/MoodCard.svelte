<script lang="ts">
	import { enhance } from '$app/forms';
	import { moods, type LabelKind, type Mood } from '#lib/mood.ts';
	import MoodIcon from '#lib/MoodIcon.svelte';
	import MoodMonth from '#lib/MoodMonth.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const isToday = $derived(data.day === data.today);
	// As text, so loading the same mood again doesn't throw away what's being filled in.
	const saved = $derived(JSON.stringify(data.mood));
	const mood = $derived(JSON.parse(saved) as Mood | null);
	let value = $derived(mood?.value);
	let feelings = $derived(mood?.feelings ?? []);
	let tags = $derived(mood?.tags ?? []);
	let note = $derived(mood?.note ?? '');

	const daysSoFar = $derived(
		Number((data.today < data.monthEnd ? data.today : data.monthEnd).slice(8))
	);
</script>

{#snippet edit(kind: LabelKind, title: string)}
	<details>
		<summary>{title}</summary>
		<!-- The lists belong to no day, but the day keeps this page open without JavaScript. -->
		<form method="POST" action="?/setLabels&day={data.day}" {@attach enhance()}>
			<input type="hidden" name="kind" value={kind} />
			<div class="names">
				{#each data.labels[kind] as { id, name } (id)}
					<input name="label-{id}" aria-label="Name of {name}" maxlength="30" value={name} />
				{/each}
			</div>
			<small>A new name shows on past days too. Empty one to remove it. Past days keep it.</small>
			<label for="added-{kind}">Add more, one per line</label>
			<textarea id="added-{kind}" name="added" rows="2"></textarea>
			<div class="buttons"><button class="button">Save</button></div>
		</form>
	</details>
{/snippet}

<section class="card">
	<h2>{isToday ? 'How was today?' : 'How was this day?'}</h2>
	<form
		method="POST"
		action="?/setMood&day={data.day}"
		{@attach enhance(
			() =>
				({ update }) =>
					update({ reset: false })
		)}
	>
		<fieldset class="moods">
			<legend>Mood from 1, worst, to 10, best</legend>
			{#each moods as name, i (name)}
				<label style:--glass="var(--glass-{i + 1})">
					<input
						type="radio"
						name="mood"
						value={i + 1}
						aria-label={name}
						bind:group={value}
						required
					/>
					<b>{i + 1}</b>
				</label>
			{/each}
		</fieldset>
		<p class="chosen">
			{#if value}
				<MoodIcon {value} />
				{moods[value - 1]}
			{:else}
				1 is the worst, 10 is the best.
			{/if}
		</p>
		{#if data.choices.feelings.length}
			<fieldset class="labels">
				<legend>Feelings</legend>
				{#each data.choices.feelings as name (name)}
					<label class="pill">
						<input type="checkbox" name="feeling" value={name} bind:group={feelings} />
						{name}
					</label>
				{/each}
			</fieldset>
		{/if}
		{#if data.choices.tags.length}
			<fieldset class="labels">
				<legend>What shaped the day</legend>
				{#each data.choices.tags as name (name)}
					<label class="pill">
						<input type="checkbox" name="tag" value={name} bind:group={tags} />
						{name}
					</label>
				{/each}
			</fieldset>
		{/if}
		<label for="note">One line about {isToday ? 'today' : 'the day'}</label>
		<input id="note" name="note" maxlength="140" placeholder="Optional" bind:value={note} />
		<div class="buttons">
			<button class="button">Save mood</button>
			{#if mood}
				<button class="quiet" formaction="?/removeMood&day={data.day}" formnovalidate>
					Remove mood
				</button>
			{/if}
		</div>
	</form>
	<div class="month">
		<MoodMonth day={data.day} today={data.today} moods={data.monthMoods} />
		<small>
			{Object.keys(data.monthMoods).length} of {daysSoFar}
			{daysSoFar === 1 ? 'day' : 'days'}
			{isToday ? 'this' : 'that'} month have a mood.
		</small>
	</div>
	{@render edit('feeling', 'Edit feelings')}
	{@render edit('tag', 'Edit tags')}
</section>

<style>
	fieldset {
		position: relative;
		min-width: 0;
		margin: 16px 0;
		padding: 0;
		border: 0;
	}

	.moods legend,
	fieldset input {
		position: absolute;
		width: 1px;
		height: 1px;
		min-height: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	fieldset label {
		position: relative;
		margin: 0;
		cursor: pointer;
	}

	fieldset label:has(:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}

	.moods {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 10px;
	}

	.moods label {
		display: grid;
		place-items: center;
		min-height: 48px;
		border-radius: 6px;
		background: linear-gradient(118deg, var(--glass-shine) 0 34%, transparent 34.5%), var(--glass);
	}

	.moods label:has(:checked) {
		box-shadow:
			0 0 0 3px var(--card),
			0 0 0 6px var(--ink);
	}

	/* The number has its own dark back, so it can be read on every colour. */
	.moods b {
		min-width: 28px;
		border-radius: 6px;
		background: var(--glass-lead);
		color: var(--glass-empty);
		text-align: center;
	}

	.chosen {
		display: flex;
		gap: 10px;
		align-items: center;
		min-height: 44px;
		margin: 0;
	}

	.chosen > :global(svg) {
		width: 44px;
	}

	.labels legend {
		padding: 0;
		margin-bottom: 8px;
		font-weight: 600;
	}

	.labels {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.labels label {
		min-height: 44px;
		align-content: center;
		font-weight: 400;
	}

	.labels label:has(:checked) {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--on-ink);
	}

	.buttons {
		display: flex;
		gap: 18px;
		margin-top: 14px;
	}

	.month {
		display: grid;
		grid-template-columns: minmax(118px, 170px) minmax(110px, 1fr);
		gap: 16px;
		align-items: center;
		margin-top: 20px;
		padding: 16px;
		border-radius: 18px;
		background: var(--soft);
	}

	.names {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
		gap: 8px;
		margin: 6px 0;
	}

	details {
		margin-top: 10px;
	}
</style>
