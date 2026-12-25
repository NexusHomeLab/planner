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
