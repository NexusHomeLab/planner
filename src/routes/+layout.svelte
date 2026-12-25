<script lang="ts">
	import '@fontsource/caprasimo/latin.css';
	import '@fontsource-variable/albert-sans';
	import { resolve } from '$app/paths';
	import '#lib/theme.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.username}
	<header>
		<a class="brand" href={resolve('/')}>Our days</a>
		<form method="POST" action="/logout">
			<button class="quiet">Log out {data.username}</button>
		</form>
	</header>
{/if}

{@render children()}

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		max-width: 1160px;
		margin: auto;
		padding: 12px 20px;
	}

	.brand {
		font: 400 22px var(--head);
		color: inherit;
		text-decoration: none;
	}
</style>
