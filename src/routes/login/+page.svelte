<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let username = $derived(form?.username ?? '');
</script>

<svelte:head>
	<title>Log in · Pillar</title>
</svelte:head>

<main>
	<form method="POST" class="card">
		<h1>Pillar</h1>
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
	main {
		display: grid;
		min-height: 100dvh;
		padding: 20px;
		place-items: center;
	}

	form {
		display: grid;
		gap: 18px;
		width: min(100%, 380px);
	}

	h1 {
		font-size: 32px;
	}
</style>
