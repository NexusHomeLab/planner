<script lang="ts">
	interface Props {
		to: 'previous' | 'next';
		/** Null where there's nothing to open. The arrow keeps its place, so the buttons next to it do too. */
		href: string | null | undefined;
		label: string;
	}
	let { to, href, label }: Props = $props();
</script>

<!-- The page keeps its place and its focus. The addresses come from `resolve` where this is used. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<a
	href={href ?? undefined}
	aria-label={label}
	class="arrow"
	data-sveltekit-reset="false"
	role={href ? undefined : 'link'}
	aria-disabled={href ? undefined : 'true'}
	tabindex={href ? undefined : -1}
>
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path d={to === 'previous' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
	</svg>
</a>
