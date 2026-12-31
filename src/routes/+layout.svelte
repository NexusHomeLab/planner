<script lang="ts">
	import '@fontsource/marcellus/latin.css';
	import '@fontsource-variable/commissioner';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import '#lib/theme.css';
	import Steps from '#lib/Steps.svelte';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	const pages = [
		{ path: '/(today)', title: 'Today' },
		{ path: '/log', title: 'Log' },
		{ path: '/progress', title: 'Progress' },
		{ path: '/trackers', title: 'Trackers' }
	] as const;

	const partsOfToday = ['/(today)', '/week', '/goals', '/(today)/habits/[id]'];
	/** Pages that go on with the dark top themselves, and put the steps below it. */
	const goesOn = $derived(!page.error && partsOfToday.includes(page.route.id ?? ''));

	const isCurrent = (path: string) =>
		page.url.pathname === path ||
		(path === '/(today)' && partsOfToday.includes(page.route.id ?? ''));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.username}
	<div class={['porphyry', { goesOn }]}>
		<header>
			<a class="brand" href={resolve('/(today)')}>Pillar</a>
			<nav aria-label="Pages">
				{#each pages as { path, title } (path)}
					<a href={resolve(path)} aria-current={isCurrent(path) ? 'page' : undefined}>
						{title}
					</a>
				{/each}
			</nav>
			<!-- The name is always there for screen readers, and shows as a tooltip. -->
			<a
				class="icon"
				href={resolve('/settings')}
				aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="3" />
					<path
						d="M10.2 3h3.6l.6 2.7 1.7 1 2.6-.9 1.8 3.1-2 1.9v2.4l2 1.9-1.8 3.1-2.6-.9-1.7 1-.6 2.7h-3.6l-.6-2.7-1.7-1-2.6.9-1.8-3.1 2-1.9v-2.4l-2-1.9 1.8-3.1 2.6.9 1.7-1z"
					/>
				</svg>
				<span>Settings</span>
			</a>
		</header>
	</div>
	{#if !goesOn}<Steps />{/if}
{/if}

<div class="contents" data-scores={data.scoreSet}>{@render children()}</div>

<style>
	.contents {
		display: contents;
	}

	.porphyry {
		background: linear-gradient(var(--porphyry-top), var(--porphyry-bottom));
	}

	.goesOn {
		background: var(--porphyry-top);
	}

	header {
		display: flex;
		align-items: center;
		gap: 26px;
		max-width: 1120px;
		margin: auto;
		padding: 16px 28px;
	}

	.brand {
		margin-right: auto;
		font: 400 27px var(--head);
		color: inherit;
		--rest: transparent;
	}

	nav {
		display: flex;
		gap: 26px;
	}

	nav a {
		display: grid;
		min-height: 44px;
		place-items: center;
		border-block: 2px solid transparent;
		color: inherit;
		font-weight: 550;
		text-decoration: none;
		transition: border-color 0.15s;
	}

	nav a[aria-current] {
		border-bottom-color: var(--bronze);
	}

	.icon {
		position: relative;
		display: grid;
		width: 44px;
		height: 44px;
		margin-right: -11px;
		place-items: center;
		border-radius: var(--radius);
		color: inherit;
	}

	.icon:hover {
		background: var(--soft);
	}

	.icon[aria-current] {
		color: var(--bronze);
	}

	.icon svg {
		width: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.icon span {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 2;
		width: max-content;
		padding: 4px 12px;
		border: 1px solid var(--porphyry-line);
		border-radius: var(--radius);
		background: var(--porphyry);
		font-size: 14px;
		opacity: 0;
		pointer-events: none;
	}

	.icon:focus-visible span {
		opacity: 1;
	}

	/* On a touch screen it would stay after a tap. */
	@media (hover: hover) {
		nav a:not([aria-current]):hover {
			border-bottom-color: var(--gold);
		}

		.icon:hover {
			box-shadow: inset 0 -3px var(--gold);
		}

		.icon:hover span {
			opacity: 1;
		}
	}

	@media (max-width: 820px) {
		header {
			padding-inline: 20px;
		}

		nav {
			position: fixed;
			inset: auto 0 0;
			z-index: 2;
			gap: 12px;
			justify-content: space-between;
			padding: 6px 20px calc(6px + env(safe-area-inset-bottom));
			border-top: 1px solid var(--porphyry-line);
			background: var(--porphyry);
		}

		nav a {
			min-width: 44px;
		}

		:global(.page) {
			padding-bottom: calc(110px + env(safe-area-inset-bottom));
		}

		/* What gets the focus isn't left behind the bar. */
		:global(html) {
			scroll-padding-bottom: calc(76px + env(safe-area-inset-bottom));
		}
	}

	/* With the keyboard of a phone open there's little room, and an iPhone would put the bar over the page. */
	@media (max-width: 820px) and (pointer: coarse) {
		:global(body:has(:is(input:not([type='checkbox'], [type='radio']), textarea):focus)) nav {
			visibility: hidden;
		}
	}
</style>
