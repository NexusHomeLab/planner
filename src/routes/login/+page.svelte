<script lang="ts">
	import { resolve } from '$app/paths';
	import Entrance from '#lib/Entrance.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let username = $derived(form?.username ?? '');
</script>

<svelte:head>
	<title>Log in · Pillar</title>
</svelte:head>

<Entrance>
	<form method="POST">
		<h2>Log in</h2>
		{#if form?.message}
			<p class="notice" role="alert">{form.message}</p>
		{/if}
		<div>
			<label for="username">Username</label>
			<input
				id="username"
				name="username"
				bind:value={username}
				autocomplete="username"
				autocapitalize="none"
				spellcheck="false"
				maxlength="100"
				required
			/>
		</div>
		<div>
			<label for="password">Password</label>
			<input
				id="password"
				name="password"
				type="password"
				autocomplete="current-password"
				maxlength="1000"
				required
			/>
		</div>
		<button class="button">Log in</button>
	</form>
	<a href={resolve('/login/forgotten')}>Forgot your password?</a>
</Entrance>

<style>
	a {
		justify-self: start;
		min-height: 44px;
		align-content: center;
		color: inherit;
	}
</style>
