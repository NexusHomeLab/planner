<script lang="ts">
	import { enhance } from '$app/forms';
	import { keepFocus } from '#lib/keep-focus.ts';
	import { moods, type LabelKind } from '#lib/mood.ts';
	import MoodMonth from '#lib/MoodMonth.svelte';
	import LabelPicker from './LabelPicker.svelte';
	import type { LayoutData as PageData } from './(today)/$types';

	interface Props {
		data: PageData;
		/** What keeps the day in the address after saving, if it should stay there. */
		keepDay: string;
	}
	let { data, keepDay }: Props = $props();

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
		<!-- The lists belong to no day, but a past day stays open. -->
		<form method="POST" action="?/setLabels{keepDay}">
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

<section class="card mood" id="mood">
	<div class="title">
		<h3>Mood</h3>
		<small>
			{Object.keys(data.monthMoods).length} of {daysSoFar}
			{daysSoFar === 1 ? 'day' : 'days'} logged
			<span class="hidden">{isToday ? 'this' : 'that'} month.</span>
		</small>
		<div class="month">
			<MoodMonth day={data.day} today={data.today} moods={data.monthMoods} />
		</div>
	</div>
	<form
		method="POST"
		action="?/setMood{keepDay}"
		class="parts"
		{@attach enhance(keepFocus({ reset: false }))}
	>
		<input type="hidden" name="day" value={data.day} />
		<div>
			<label for="note">How was your day?</label>
			<input
				id="note"
				name="note"
				maxlength="140"
				placeholder="One line, optional"
				bind:value={note}
			/>
		</div>
		<fieldset class="moods">
			<legend>Score</legend>
			<div class="scale">
				{#each moods as name, i (name)}
					<label style:background="var(--score-{i + 1})" style:color="var(--on-score-{i + 1})">
						<input
							type="radio"
							name="mood"
							value={i + 1}
							aria-label={name}
							bind:group={value}
							required
						/>
						{i + 1}
					</label>
				{/each}
			</div>
			<div class="ends"><small>1 is worst</small><small>10 is best</small></div>
		</fieldset>
		<div>
			<LabelPicker
				kind="feeling"
				title="Feelings"
				choices={data.choices.feeling}
				bind:chosen={feelings}
				save={saveList}
			/>
		</div>
		<div>
			<LabelPicker
				kind="tag"
				title="What shaped the day"
				choices={data.choices.tag}
				bind:chosen={tags}
				save={saveList}
			/>
		</div>
		<div class="actions">
			<button class="button">Save mood</button>
			{#if mood}
				<button class="quiet" formaction="?/removeMood{keepDay}" formnovalidate>
					Remove mood
				</button>
			{/if}
		</div>
	</form>
	<!-- Sends the changes that the two fields above make to the lists. A form can't be inside another one. -->
	<form
		bind:this={listForm}
		method="POST"
		action="?/setLabels{keepDay}"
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
	.mood {
		container-type: inline-size;
	}

	.title {
		display: flex;
		gap: 12px;
		align-items: center;
		text-align: right;
	}

	h3 {
		flex: 1;
		font-size: 23px;
		text-align: left;
	}

	.month {
		flex: none;
		width: 82px;
	}

	/* The same space above every part. */
	.parts {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
		margin-top: 16px;
	}

	.parts label[for],
	legend {
		margin: 0 0 8px;
		padding: 0;
		font-weight: 600;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.moods input,
	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		min-height: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.scale {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 6px;
	}

	@container (min-width: 400px) {
		.scale {
			grid-template-columns: repeat(10, minmax(0, 1fr));
			gap: 2px;
		}
	}

	.scale label {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 48px;
		margin: 0;
		font-weight: 650;
		cursor: pointer;
	}

	.scale label:has(:focus-visible) {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	.scale label:has(:checked) {
		z-index: 1;
		box-shadow:
			0 0 0 2px var(--card),
			0 0 0 5px var(--ink);
	}

	.ends {
		display: flex;
		justify-content: space-between;
		margin-top: 6px;
	}

	.actions {
		display: grid;
		gap: 4px;
	}

	.actions .button {
		min-height: 48px;
	}

	.buttons {
		margin-top: 14px;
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
