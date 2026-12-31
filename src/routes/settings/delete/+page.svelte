<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const count = (n: number, one: string, more: string) =>
		`${n.toLocaleString('en')} ${n === 1 ? one : more}`;
	const lost = $derived([
		count(data.counts.trackers, 'habit, goal or budget', 'habits, goals and budgets'),
		count(data.counts.amounts, 'logged amount', 'logged amounts'),
		count(data.counts.moods, 'mood', 'moods'),
		count(data.counts.todos, 'to-do', 'to-dos'),
		count(data.counts.logEntries, 'entry in the log', 'entries in the log'),
		count(data.counts.keys, 'access key', 'access keys') +
			(data.counts.keys ? ', so what uses them stops working' : ''),
		count(data.counts.invitations, 'invitation', 'invitations')
	]);
</script>

<svelte:head>
	<title>Delete all your data · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>Delete all your data</h1>

	{#if form && 'deleted' in form}
		<p role="status">Everything is deleted.</p>
		<div><a href={resolve('/(today)')} class="button">Start over</a></div>
	{:else}
		<div>
			<p id="lost">This deletes everything you put into Pillar:</p>
			<ul>
				{#each lost as line (line)}<li>{line}</li>{/each}
			</ul>
			<p>
				Notes, suggestions and your own feelings and tags go too. Your account stays, with its
				password, time zone and colours. Nobody else’s data changes. Backups made on the server
				before now still have yours.
			</p>
		</div>

		<div>
			<p><b>It can’t be undone.</b> You can download everything first.</p>
			<a
				href={resolve('/settings/export/[file]', { file: 'everything.json' })}
				class="pill"
				download
			>
				Download everything (JSON)
			</a>
		</div>

		<form method="POST" action="?/delete" {@attach enhance()}>
			{#if form?.message}
				<p class="notice" role="alert">{form.message}</p>
			{/if}
			<div>
				<label for="password">Your password</label>
				<input
					id="password"
					name="password"
					type="password"
					autocomplete="current-password"
					maxlength="1000"
					required
				/>
			</div>
			<div class="actions">
				<button class="button danger" aria-describedby="lost">Delete everything</button>
				<a href={resolve('/settings')} class="pill">Keep it</a>
			</div>
		</form>
	{/if}
</main>

<style>
	p {
		margin: 0 0 10px;
	}

	ul {
		margin: 0 0 14px;
		padding-left: 22px;
	}

	form {
		display: grid;
		gap: 14px;
		max-width: 400px;
	}

	.notice {
		margin: 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
