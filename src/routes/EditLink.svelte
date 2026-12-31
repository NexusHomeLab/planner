<script lang="ts">
	import { resolve } from '$app/paths';

	/** A pencil that opens the page for changing a habit, a budget or a goal. */
	let { id, name }: { id: number; name: string } = $props();
</script>

<a href={resolve('/trackers/[id]', { id: `${id}` })} aria-label="Edit {name}">
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z M13.5 7l3.5 3.5" />
	</svg>
</a>

<style>
	a {
		display: grid;
		flex: none;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: var(--radius);
		color: var(--mute);
		transition: box-shadow 0.15s;
	}

	@media (hover: hover) {
		a:hover {
			box-shadow: inset 0 -3px var(--gold);
		}
	}

	svg {
		width: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
