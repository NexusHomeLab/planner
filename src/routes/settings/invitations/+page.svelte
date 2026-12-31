<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { oneAtATime } from '#lib/one-at-a-time.ts';
	import RequestId from '#lib/RequestId.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Invitations · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>Invitations</h1>
	<p>
		With a link from here, someone can create their own account. Everyone only sees their own data.
	</p>
	<div><a class="pill" href={resolve('/settings')}>Back to Settings</a></div>

	<p role="status">{form && 'cancelled' in form ? 'Cancelled. The link no longer works.' : ''}</p>
	{#if form && 'repeated' in form}
		<p class="notice" role="alert">
			It was already created. If you didn’t copy the link, cancel it and create another one.
		</p>
	{/if}
	{#if form && 'link' in form}
		<section class="card" role="status">
			<h2>Send this link to one person</h2>
			<p>This is the only time it’s shown. Anyone who has it can create an account with it.</p>
			<code>{form.link}</code>
		</section>
	{/if}

	<form method="POST" action="?/create" {@attach enhance(oneAtATime())}>
		<RequestId />
		<button class="button">Create an invitation</button>
		<small>It works once, for 7 days.</small>
	</form>

	{#if data.invitations.length}
		<section>
			<h2>Not used yet</h2>
			<ul>
				{#each data.invitations as { id, until } (id)}
					<li>
						<span>Works until {until}</span>
						<form method="POST" action="?/cancel" {@attach enhance()}>
							<input type="hidden" name="invitation" value={id} />
							<button class="move" aria-label="Cancel the one that works until {until}">
								Cancel
							</button>
						</form>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	p {
		margin: 0;
	}

	[role='status']:empty {
		display: none;
	}

	section > :is(p, code) {
		margin-top: 12px;
	}

	code {
		display: block;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
		overflow-wrap: anywhere;
		user-select: all;
	}

	main > form {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 14px;
		align-items: center;
	}

	ul {
		margin: 8px 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 16px;
		align-items: center;
		justify-content: space-between;
		padding: 6px 0;
		border-bottom: 1px solid var(--line);
	}
</style>
