<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDay } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Entry of {formatDay(data.entry.day)} · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>Entry of {formatDay(data.entry.day)}</h1>
	{#if form?.message}
		<p class="notice" role="alert">{form.message}</p>
	{/if}
	<form method="POST" action="?/save" class="fields" {@attach enhance()}>
		<div class="wide">
			<label for="text">Text</label>
			<textarea id="text" name="text" rows="4" maxlength="500" value={data.entry.text} required
			></textarea>
		</div>
		<div>
			<label for="kind">Kind</label>
			<select id="kind" name="kind" value={data.entry.kind}>
				<option value="note">Note</option>
				<option value="event">Event</option>
			</select>
		</div>
		<button class="button">Save</button>
	</form>
	<form method="POST" action="?/delete" {@attach enhance()}>
		<button class="quiet">Delete this entry</button>
	</form>
</main>
