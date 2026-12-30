<script lang="ts">
	import { enhance } from '$app/forms';
	import { moods, type LabelKind } from '#lib/mood.ts';
	import MoodIcon from '#lib/MoodIcon.svelte';
	import MoodMonth from '#lib/MoodMonth.svelte';
	import LabelPicker from './LabelPicker.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const isToday = $derived(data.day === data.today);
	const chosen = (choices: PageData['choices']['tag']) =>
		choices.filter((choice) => choice.chosen).map(({ id }) => id);
	// As text, so loading the same mood again doesn't throw away what's being filled in.
	const saved = $derived(
		JSON.stringify({
			mood: data.mood,
			feelings: chosen(data.choices.feeling).sort(),
			tags: chosen(data.choices.tag).sort()
		})
	);
	const day = $derived(
		JSON.parse(saved) as { mood: PageData['mood']; feelings: number[]; tags: number[] }
	);
	const mood = $derived(day.mood);
	let value = $derived(mood?.value);
	let feelings = $derived(day.feelings);
	let tags = $derived(day.tags);
	let note = $derived(mood?.note ?? '');

	let listForm: HTMLFormElement;
	let sending: { fields: Record<string, string>; done: (worked: boolean) => void };
	const saveList = (kind: LabelKind, fields: Record<string, string>) =>
		new Promise<boolean>((done) => {
			sending = { fields: { kind, ...fields }, done };
			listForm.requestSubmit();
		});

	const daysSoFar = $derived(
		Number((data.today < data.monthEnd ? data.today : data.monthEnd).slice(8))
	);
</script>

<!-- With JavaScript, the names are changed where they're chosen. -->
{#snippet edit(kind: LabelKind, title: string)}
	<details>
		<summary>{title}</summary>
		<!-- The lists belong to no day, but the day keeps this page open. -->
		<form method="POST" action="?/setLabels&day={data.day}">
			<input type="hidden" name="kind" value={kind} />
			<div class="names">
				{#each data.choices[kind].filter(({ listed }) => listed) as { id, name } (id)}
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
		<div class="labels">
			<LabelPicker
				kind="feeling"
				title="Feelings"
				choices={data.choices.feeling}
				bind:chosen={feelings}
				save={saveList}
			/>
		</div>
		<div class="labels">
			<LabelPicker
				kind="tag"
				title="What shaped the day"
				choices={data.choices.tag}
				bind:chosen={tags}
				save={saveList}
			/>
		</div>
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
	<!-- Sends the changes that the two fields above make to the lists. A form can't be inside another one. -->
	<form
		bind:this={listForm}
		method="POST"
		action="?/setLabels&day={data.day}"
		hidden
		{@attach enhance(({ formData }) => {
			for (const [name, value] of Object.entries(sending.fields)) formData.set(name, value);
			const { done } = sending;
			return async ({ result, update }) => {
				// The page would go back to its top if its address changed.
				await update({ reset: false, navigate: false });
				done(result.type === 'success');
			};
		})}
	></form>
	<div class="plain">
		{@render edit('feeling', 'Edit feelings')}
		{@render edit('tag', 'Edit tags')}
	</div>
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

	.labels {
		margin: 16px 0;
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

	.plain {
		display: none;
	}

	@media (scripting: none) {
		.plain {
			display: block;
		}
	}
</style>
