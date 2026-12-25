<script lang="ts">
	import { enhance } from '$app/forms';
	import { moods, type Mood } from '#lib/mood.ts';
	import MoodIcon from '#lib/MoodIcon.svelte';
	import MoodMonth from '#lib/MoodMonth.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const isToday = $derived(data.day === data.today);
	// As text, so loading the same mood again doesn't throw away what's being filled in.
	const saved = $derived(JSON.stringify(data.mood));
	const mood = $derived(JSON.parse(saved) as Mood | null);
	let value = $derived(mood?.value);
	let tags = $derived(mood?.tags ?? []);
	let note = $derived(mood?.note ?? '');

	const daysSoFar = $derived(
		Number((data.today < data.monthEnd ? data.today : data.monthEnd).slice(8))
	);
</script>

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
			<legend>Mood</legend>
			{#each moods as name, i (name)}
				<label>
					<input type="radio" name="mood" value={i + 1} bind:group={value} required />
					<MoodIcon value={i + 1} />
					{name}
				</label>
			{/each}
		</fieldset>
		{#if data.tags.length}
			<fieldset class="tags">
				<legend>What shaped the day</legend>
				{#each data.tags as tag (tag)}
					<label class="pill">
						<input type="checkbox" name="tag" value={tag} bind:group={tags} />
						{tag}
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
	<details>
		<summary>Edit tags</summary>
		<!-- Tags belong to no day, but the day keeps this page open without JavaScript. -->
		<form method="POST" action="?/setTags&day={data.day}" {@attach enhance()}>
			<label for="tags">One tag per line</label>
			<textarea id="tags" name="tags" rows="6">{data.ownTags.join('\n')}</textarea>
			<small>Days that already have a tag keep it.</small>
			<div class="buttons"><button class="button">Save tags</button></div>
		</form>
	</details>
</section>

<style>
	fieldset {
		position: relative;
		min-width: 0;
		margin: 16px 0;
		padding: 0;
		border: 0;
	}

	legend,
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
		gap: 4px;
	}

	.moods label {
		padding: 10px 4px;
		border-radius: var(--radius);
		font-size: 14px;
		text-align: center;
	}

	.moods label > :global(svg) {
		max-width: 54px;
		margin: 0 auto 6px;
	}

	.moods label:has(:checked) {
		background: color-mix(in srgb, var(--accent) 26%, transparent);
		box-shadow: inset 0 0 0 2px var(--ink);
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.tags label {
		min-height: 44px;
		align-content: center;
		font-weight: 400;
	}

	.tags label:has(:checked) {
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

	details {
		margin-top: 10px;
	}
</style>
