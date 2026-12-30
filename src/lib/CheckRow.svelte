<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { keepFocus } from '#lib/keep-focus.ts';

	/** Something to finish, with a box to check it off or to take that back. */
	interface Props {
		name: string;
		finished: boolean;
		/** Where the box posts to. */
		action: string;
		/** The hidden fields of the box. */
		fields: Snippet;
		/** Below the name. */
		detail?: string;
		late?: boolean;
		/** Makes the name a link. */
		href?: string;
		/** On the right. */
		children?: Snippet;
	}
	let { name, finished, action, fields, detail, late = false, href, children }: Props = $props();
</script>

<div class={['row', { finished, late }]}>
	<form method="POST" {action} {@attach enhance(keepFocus())}>
		{@render fields()}
		<button role="checkbox" aria-checked={finished} aria-label={name}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				{#if finished}<path d="M6 12.5l4 4 8-9" />{/if}
			</svg>
		</button>
	</form>
	<div>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
		{#if href}<a {href}>{name}</a>{:else}<b>{name}</b>{/if}
		{#if detail}<small>{detail}</small>{/if}
	</div>
	{@render children?.()}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) auto;
		gap: 0 6px;
		align-items: center;
		min-height: 56px;
		padding: 4px 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	button {
		display: grid;
		width: 44px;
		height: 44px;
		padding: 0;
		place-items: center;
	}

	svg {
		width: 22px;
		height: 22px;
		border: 1.5px solid var(--edge);
		border-radius: 2px;
		fill: none;
		stroke: var(--card);
		stroke-width: 3;
	}

	a,
	b {
		font-weight: 600;
	}

	a {
		display: inline-block;
		padding: 4px 0;
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	small {
		display: block;
	}

	.late svg {
		border-color: var(--over);
	}

	.late small {
		color: var(--over);
	}

	.finished svg {
		border-color: var(--good);
		background: var(--good);
	}

	.finished :is(a, b) {
		color: var(--mute);
		text-decoration: line-through;
	}
</style>
