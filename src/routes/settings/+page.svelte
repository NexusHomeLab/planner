<script lang="ts">
	import { resolve } from '$app/paths';
	import { themes } from '#lib/theme.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Settings · Pillar</title>
</svelte:head>

<main class="page">
	<div>
		<h1>Settings</h1>
		<p>Signed in as <b>{data.username}</b></p>
	</div>

	<section class="card">
		<h2 id="colours">Colours</h2>
		<p>Only for this device. Auto follows the device’s own setting.</p>
		<!-- Not enhanced: the page has to load again to get the other colours. -->
		<form method="POST" action="/theme" class="segments" role="group" aria-labelledby="colours">
			{#each themes as theme (theme)}
				<button name="theme" value={theme} aria-pressed={data.theme === theme}>
					{theme[0].toUpperCase() + theme.slice(1)}
				</button>
			{/each}
		</form>
	</section>

	<section class="card">
		<h2>Access keys</h2>
		<p>A key lets another app or an assistant use your data without your password.</p>
		<div class="links">
			<a href={resolve('/settings/keys')} class="pill">Access keys</a>
			<a href={resolve('/settings/keys/activity')} class="pill">What your keys did</a>
		</div>
	</section>
</main>

<style>
	p {
		margin: 8px 0 0;
		overflow-wrap: anywhere;
	}

	.segments {
		width: fit-content;
		margin-top: 14px;
		background: var(--soft);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 14px;
	}
</style>
