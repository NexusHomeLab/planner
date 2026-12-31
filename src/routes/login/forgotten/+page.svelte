<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Entrance from '#lib/Entrance.svelte';
	import { keepFocus } from '#lib/keep-focus.ts';
	import NewPassword from '#lib/NewPassword.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let code = $derived(form?.code ?? '');
	let username = $derived(form?.username ?? '');
</script>

<svelte:head>
	<title>Forgot your password? · Pillar</title>
</svelte:head>

<Entrance>
	<h2>Forgot your password?</h2>
	<p id="where">
		Pillar can write a code to its logs, together with the usernames. Whoever looks after the server
		can read them. With Docker, this shows them:
		<code>docker compose logs planner</code>
	</p>
	<form method="POST" action="?/ask" {@attach enhance(keepFocus())}>
		<button class="pill">Write a code to the logs</button>
		<p role="status">
			{form && 'asked' in form
				? 'There’s a code in the logs. It works once, until 15 minutes after it was written.'
				: ''}
		</p>
	</form>

	<form method="POST" action="?/choose">
		<h2>Choose a new password</h2>
		{#if form?.message}
			<p class="notice" role="alert">{form.message}</p>
		{/if}
		<div>
			<label for="code">Code from the logs</label>
			<input
				id="code"
				name="code"
				bind:value={code}
				autocomplete="off"
				autocapitalize="characters"
				spellcheck="false"
				maxlength="30"
				aria-describedby="where"
				required
			/>
		</div>
		<div>
			<label for="username">Username</label>
			<input
				id="username"
				name="username"
				bind:value={username}
				autocomplete="username"
				autocapitalize="none"
				spellcheck="false"
				maxlength="30"
				required
			/>
		</div>
		<NewPassword label="New password" />
		<small>This logs you out on every other device. Access keys keep working.</small>
		<button class="button">Save and log in</button>
	</form>
	<a href={resolve('/login')}>Back to the login page</a>
</Entrance>

<style>
	[role='status']:empty {
		display: none;
	}

	a {
		justify-self: start;
		min-height: 44px;
		align-content: center;
		color: inherit;
	}
</style>
