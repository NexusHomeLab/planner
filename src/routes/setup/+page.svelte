<script lang="ts">
	import { onMount } from 'svelte';
	import Steps from '#lib/Steps.svelte';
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

<header class="porphyry">
	<h1>Pillar</h1>
</header>
<Steps />

<main class="page">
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
		<div>
			<label for="password">Password</label>
			<input
				id="password"
				name="password"
				type="password"
				autocomplete="new-password"
				minlength="10"
				maxlength="1000"
				aria-describedby="long"
				required
			/>
			<small id="long">At least 10 characters.</small>
		</div>
		<div>
			<label for="again">Password again</label>
			<input
				id="again"
				name="again"
				type="password"
				autocomplete="new-password"
				maxlength="1000"
				required
			/>
		</div>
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
</main>

<style>
	header {
		padding: 44px 20px 40px;
		background: linear-gradient(var(--porphyry-top), var(--porphyry-bottom));
		text-align: center;
	}

	h1 {
		font-size: 50px;
	}

	form {
		display: grid;
		gap: 18px;
		width: min(100%, 340px);
		margin: auto;
	}

	p {
		margin: 0;
	}

	code {
		display: block;
		margin-top: 8px;
		overflow-wrap: anywhere;
	}

	select {
		width: 100%;
	}
</style>
