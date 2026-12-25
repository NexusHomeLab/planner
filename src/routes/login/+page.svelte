<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Log in · Our days</title>
</svelte:head>

<main>
	<form method="POST" class="card">
		<h1>Our days</h1>
		{#if form?.message}
			<p role="alert">{form.message}</p>
		{/if}
		<div>
			<label for="username">Username</label>
			<input
				id="username"
				name="username"
				value={form?.username ?? ''}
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

	p {
		margin: 0;
		padding: 12px 16px;
		border-radius: 14px;
		background: var(--quote);
	}
</style>
