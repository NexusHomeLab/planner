<script lang="ts">
	import AccountFields from '#lib/AccountFields.svelte';
	import Entrance from '#lib/Entrance.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let code = $derived(form?.code ?? '');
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
		<AccountFields timeZones={data.timeZones} typed={form} />
		<button class="button">Create account</button>
	</form>
</Entrance>
