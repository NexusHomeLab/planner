<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDay } from '#lib/format.ts';
	import { logKinds } from '#lib/log.ts';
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
			<span id="kind" class="label">Kind</span>
			<div class="segments" role="radiogroup" aria-labelledby="kind">
				{#each ['note', 'event'] as const as kind (kind)}
					<label>
						<input type="radio" name="kind" value={kind} checked={kind === data.entry.kind} />
						{logKinds[kind]}
					</label>
				{/each}
			</div>
		</div>
		<button class="button">Save</button>
	</form>
	<form method="POST" action="?/delete" {@attach enhance()}>
		<button class="quiet">Delete this entry</button>
	</form>
</main>
