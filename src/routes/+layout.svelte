<script lang="ts">
	import '@fontsource/caprasimo/latin.css';
	import '@fontsource-variable/albert-sans';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import '#lib/theme.css';
	import { themes } from '#lib/theme.ts';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	const pages = [
		{ path: '/', title: 'Today' },
		{ path: '/calendar', title: 'Calendar' },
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
		<!-- Not enhanced: the page has to load again to get the other colours. -->
		<form method="POST" action="/theme" class="themes" role="group" aria-label="Colours">
			<input type="hidden" name="page" value={page.url.pathname + page.url.search} />
			{#each themes as theme (theme)}
				<button name="theme" value={theme} aria-pressed={data.theme === theme}>
					{theme[0].toUpperCase() + theme.slice(1)}
				</button>
			{/each}
		</form>
		<form method="POST" action="/logout">
			<button class="quiet">Log out <span>{data.username}</span></button>
		</form>
	</header>
{/if}

{@render children()}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 16px;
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

	.themes {
		display: flex;
		padding: 3px;
		border-radius: 25px;
		background: var(--card);
	}

	.themes button {
		padding: 0 12px;
		border-radius: 22px;
		font-size: 14px;
		font-weight: 600;
	}

	.themes [aria-pressed='true'] {
		background: var(--ink);
		color: var(--on-ink);
	}

	@media (max-width: 480px) {
		header {
			gap: 8px;
		}

		.themes button {
			padding: 0 9px;
		}

		/* No room to show it, but screen readers still say whose session it is. */
		.quiet span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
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
