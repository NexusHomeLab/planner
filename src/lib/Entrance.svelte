<script lang="ts">
	import type { Snippet } from 'svelte';
	import Steps from './Steps.svelte';

	/** What's around a form for someone who isn't logged in. */
	let { children }: { children: Snippet } = $props();
</script>

<header class="porphyry">
	<h1>Pillar</h1>
</header>
<Steps />

<main class="page">
	<div>{@render children()}</div>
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

	div,
	div > :global(form) {
		display: grid;
		gap: 18px;
	}

	div {
		width: min(100%, 340px);
		margin: auto;
	}

	div :global(p) {
		margin: 0;
	}

	div :global(code) {
		display: block;
		margin-top: 8px;
		overflow-wrap: anywhere;
	}
</style>
