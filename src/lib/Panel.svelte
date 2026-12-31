<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { afterNavigate } from '$app/navigation';

	/** A page that opens above another one. Its address opens it too, also without JavaScript. */
	interface Props {
		name: string;
		/** The page below it. */
		href: string;
		/** What was tapped. On a wide screen the panel grows out of it. */
		from: () => HTMLElement | null;
		children: Snippet;
	}
	let { name, href, from, children }: Props = $props();

	let dialog: HTMLDialogElement;
	let link: HTMLElement;
	/** So that a second tap or Escape doesn't go back twice. */
	let isLeaving = false;
	let isPressedBeside = false;
	/** Whether the page below is also the one before in the history. */
	let isBefore = false;
	afterNavigate((navigation) => {
		if (navigation.from?.route.id === navigation.to?.route.id) return;
		isBefore = navigation.type === 'link';
	});

	/** Goes back if it can. Otherwise "Back" would open the panel again. */
	function close(event: Event) {
		event.preventDefault();
		if (isLeaving) return;
		isLeaving = true;
		if (isBefore) history.back();
		else link.click();
	}

	/** Above everything, and nothing below it can be used. */
	function show() {
		isLeaving = false;
		if (dialog.matches(':modal')) return;
		// The browser gives the focus back to what has it now. Safari doesn't focus a link that's tapped.
		if (document.activeElement === document.body) from()?.focus({ preventScroll: true });
		dialog.open = false;
		dialog.showModal();
	}

	/** The page below can be used again while this one is still disappearing. */
	function leave() {
		isLeaving = true;
		dialog.close();
		dialog.open = true;
	}

	const duration = () => (prefersReducedMotion.current ? 0 : 300);

	/** Only what's behind the panel, so nothing shines through it. */
	function dim(dialog: HTMLElement) {
		const { backgroundColor } = getComputedStyle(dialog);
		return {
			duration: duration(),
			css: (t: number) =>
				`background-color: color-mix(in srgb, ${backgroundColor} ${t * 100}%, transparent)`
		};
	}

	function grow(panel: HTMLElement) {
		const options = { duration: duration(), easing: cubicOut };
		if (matchMedia('(max-width: 760px)').matches) {
			return { ...options, css: (_: number, left: number) => `translate: 0 ${left * 100}%` };
		}
		const { x, y } = panel.getBoundingClientRect();
		const start = from()?.getBoundingClientRect();
		const origin = start ? `${start.x + start.width / 2 - x}px ${start.y - y}px` : 'center';
		return {
			...options,
			css: (t: number) => `transform-origin: ${origin}; scale: ${0.1 + t * 0.9}; opacity: ${t}`
		};
	}
</script>

<dialog
	open
	aria-label={name}
	bind:this={dialog}
	{@attach show}
	onintrostart={show}
	onoutrostart={leave}
	oncancel={close}
	onclose={close}
	onpointerdown={(event) => (isPressedBeside = event.target === dialog)}
	onclick={(event) => isPressedBeside && event.target === dialog && close(event)}
	transition:dim|global
>
	<div class="panel" transition:grow|global>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- `href` is resolved where it's made -->
		<a
			bind:this={link}
			{href}
			class="close"
			aria-label="Close"
			data-sveltekit-reset="false"
			onclick={(event) => isBefore && close(event)}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		</a>
		{@render children()}
	</div>
</dialog>

<style>
	:global(html:has(dialog[open])) {
		overflow: hidden;
		scrollbar-gutter: stable;
	}

	dialog {
		position: fixed;
		inset: 0;
		z-index: 4;
		display: grid;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		padding: 32px 24px;
		place-items: center;
		border: 0;
		background: color-mix(in srgb, var(--porphyry-top) 66%, transparent);
		color: inherit;
	}

	dialog:not(:modal) {
		pointer-events: none;
	}

	/* Without JavaScript it's never modal. */
	@media (scripting: none) {
		dialog:not(:modal) {
			pointer-events: auto;
		}
	}

	dialog::backdrop {
		background: none;
	}

	.panel {
		width: min(100%, 900px);
		max-height: 100%;
		overflow: auto;
		overscroll-behavior: contain;
		padding: 12px 34px 30px;
		border-radius: 6px;
		background: var(--bg);
		box-shadow: 0 18px 50px #0007;
	}

	.close {
		position: sticky;
		top: 0;
		z-index: 2;
		display: grid;
		width: 44px;
		height: 44px;
		margin: 0 -18px 0 auto;
		place-items: center;
		border-radius: 50%;
		background: var(--bg);
		color: inherit;
	}

	/* It has the focus when the panel opens, which only matters with a keyboard. */
	@media (hover: none) {
		.close:focus-visible {
			outline: none;
		}
	}

	.close:hover {
		background: var(--soft);
	}

	svg {
		width: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
		stroke-linecap: round;
	}

	@media (max-width: 760px) {
		dialog {
			padding: 48px 0 0;
			place-items: end stretch;
		}

		.panel {
			width: 100%;
			padding: 14px 20px calc(24px + env(safe-area-inset-bottom));
			border-radius: 16px 16px 0 0;
		}

		/* Next to the name. */
		.close {
			margin: 0 -10px -44px auto;
		}
	}
</style>
