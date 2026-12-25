<script lang="ts">
	import '@fontsource/caprasimo/latin.css';
	import '@fontsource-variable/albert-sans';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import '#lib/theme.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	const pages = [
		{ path: '/', title: 'Today' },
		{ path: '/trackers', title: 'Trackers' }
	] as const;
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.username}
	<header>
		<a class="brand" href={resolve('/')}>Our days</a>
		<nav aria-label="Pages">
			{#each pages as { path, title } (path)}
				<a href={resolve(path)} aria-current={page.url.pathname === path ? 'page' : undefined}>
					{title}
				</a>
			{/each}
		</nav>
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

	nav {
		display: flex;
		gap: 4px;
		margin-left: auto;
	}

	nav a {
		display: grid;
		min-height: 44px;
		padding: 0 18px;
		place-items: center;
		border-radius: var(--radius);
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	nav a[aria-current] {
		background: var(--ink);
		color: var(--on-ink);
	}

	@media (max-width: 820px) {
		nav {
			position: fixed;
			inset: auto 0 0;
			z-index: 1;
			padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
			border-top: 1px solid var(--line);
			background: var(--card);
		}

		nav a {
			flex: 1;
			padding: 0;
		}

		:global(.page) {
			padding-bottom: 100px;
		}
	}
</style>
