<script lang="ts">
	import { onMount } from 'svelte';
	import Entrance from '#lib/Entrance.svelte';
	import NewPassword from '#lib/NewPassword.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let code = $derived(form?.code ?? '');
	let username = $derived(form?.username ?? '');
	let timeZone = $derived(form?.timeZone ?? 'UTC');

	onMount(() => {
		const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (!form && timeZone === 'UTC' && data.timeZones.includes(own)) timeZone = own;
	});
</script>

<svelte:head>
	<title>Create the first account · Pillar</title>
</svelte:head>

<Entrance>
	<form method="POST">
		<h2>Create the first account</h2>
		<p id="where">
			The code is in the logs of the app. With Docker, this shows them:
			<code>docker compose logs planner</code>
		</p>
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
		<NewPassword />
		<div>
			<label for="time-zone">Time zone</label>
			<select id="time-zone" name="timeZone" bind:value={timeZone}>
				{#each data.timeZones as zone (zone)}
					<option value={zone}>{zone.replaceAll('_', ' ')}</option>
				{/each}
			</select>
		</div>
		<button class="button">Create account</button>
	</form>
</Entrance>

<style>
	select {
		width: 100%;
	}
</style>
