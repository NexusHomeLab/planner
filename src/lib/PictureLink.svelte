<script lang="ts">
	/** The name below a pillar, an arch or a road, which leads to its numbers. The text says the same as the picture. */
	interface Props {
		name: string;
		text: string;
		done: boolean;
		/** The id of what to go to on this page. */
		target?: string;
		/** What to open instead. */
		href?: string;
		streak?: string;
		/** Whether that's open. */
		open?: boolean;
	}
	let { name, text, done, target = '', href, streak, open }: Props = $props();

	/** The link works by itself. This also puts the cursor in the field. */
	function focus(event: MouseEvent) {
		const element = document.getElementById(target);
		if (!element) return;
		event.preventDefault();
		element.focus({ preventScroll: true });
		element.scrollIntoView({ block: 'center' });
	}
</script>

<!-- What opens is above this page, which stays as it is. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -- `href` is resolved where it's made -->
<a
	href={href ?? `#${target}`}
	aria-current={open ? 'true' : undefined}
	data-sveltekit-reset="false"
	onclick={focus}
>
	<b>{name}</b>
	<span class={{ done }}>{text}</span>
	{#if streak}<span class="streak">{streak}</span>{/if}
</a>

<style>
	a {
		display: block;
		min-height: 48px;
		padding: 0 4px;
		border-radius: var(--radius);
		color: inherit;
		line-height: 1.25;
		text-align: center;
		text-decoration: none;
	}

	a[aria-current] {
		border-bottom: 2px solid var(--bronze);
		border-radius: var(--radius) var(--radius) 0 0;
	}

	a:is(:hover, [aria-current]) {
		background: var(--soft);
	}

	@media (hover: hover) {
		a:not([aria-current]):hover {
			box-shadow: inset 0 -2px var(--gold);
		}
	}

	b,
	span {
		display: block;
		overflow-wrap: break-word;
		hyphens: auto;
	}

	b {
		font-size: 17px;
		font-weight: 600;
	}

	span {
		color: var(--mute);
		font-size: 15px;
	}

	:is(.done, .streak) {
		color: var(--bronze);
	}

	.streak {
		padding: 2px 0 6px;
		font-size: 13px;
	}

	@media (max-width: 760px) {
		a {
			padding: 0 2px;
		}

		b {
			font-size: 14px;
		}

		span {
			font-size: 13px;
		}

		.streak {
			font-size: 12px;
		}
	}
</style>
