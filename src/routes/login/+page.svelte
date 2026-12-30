<script lang="ts">
	import Steps from '#lib/Steps.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let username = $derived(form?.username ?? '');
</script>

<svelte:head>
	<title>Log in · Pillar</title>
</svelte:head>

<header class="porphyry">
	<h1>Pillar</h1>
</header>
<Steps />

<main class="page">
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
</style>
