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
		{ path: '/progress', title: 'Progress' },
		{ path: '/trackers', title: 'Trackers' }
	] as const;
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.username}
	<header>
		<a class="brand" href={resolve('/')}>Pillar</a>
		<nav aria-label="Pages">
			{#each pages as { path, title } (path)}
				<a href={resolve(path)} aria-current={page.url.pathname === path ? 'page' : undefined}>
					{title}
				</a>
			{/each}
		</nav>
		<!-- The names are always there for screen readers, and show as a tooltip. -->
		<div class="icons">
			<a
				href={resolve('/settings')}
				aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="3.2" />
					<path
						d="M10.3 2.5h3.4l.5 2.7 1.9.8 2.3-1.6 2.4 2.4-1.6 2.3.8 1.9 2.7.5v3.4l-2.7.5-.8 1.9 1.6 2.3-2.4 2.4-2.3-1.6-1.9.8-.5 2.7h-3.4l-.5-2.7-1.9-.8-2.3 1.6-2.4-2.4 1.6-2.3-.8-1.9-2.7-.5v-3.4l2.7-.5.8-1.9-1.6-2.3 2.4-2.4 2.3 1.6 1.9-.8z"
						transform="translate(1.2 1.2) scale(.9)"
					/>
				</svg>
				<span>Settings</span>
			</a>
			<form method="POST" action="/logout">
				<button>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
					</svg>
					<span>Log out {data.username}</span>
				</button>
			</form>
		</div>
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

	.icons {
		display: flex;
		gap: 4px;
	}

	.icons :is(a, button) {
		position: relative;
		display: grid;
		width: 44px;
		height: 44px;
		padding: 0;
		place-items: center;
		border-radius: 50%;
		color: inherit;
	}

	.icons a[aria-current] {
		background: var(--ink);
		color: var(--on-ink);
	}

	.icons svg {
		width: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.icons span {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 2;
		width: max-content;
		max-width: 260px;
		padding: 4px 12px;
		border-radius: 10px;
		background: var(--toast);
		color: var(--on-toast);
		font-size: 14px;
		overflow-wrap: anywhere;
		opacity: 0;
		pointer-events: none;
	}

	.icons :focus-visible span {
		opacity: 1;
	}

	/* On a touch screen it would stay after a tap. */
	@media (hover: hover) {
		.icons :hover > span {
			opacity: 1;
		}
	}

	@media (max-width: 820px) {
		nav {
			position: fixed;
			inset: auto 0 0;
			z-index: 2;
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

		/* What gets the focus isn't left behind the menu. */
		:global(html) {
			scroll-padding-bottom: calc(76px + env(safe-area-inset-bottom));
		}
	}
</style>
