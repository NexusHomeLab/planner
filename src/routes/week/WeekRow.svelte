<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A habit, a budget or the mood, with a box for each day of the week. */
	interface Props {
		id?: string;
		name: string;
		detail: string;
		children: Snippet;
	}
	let { id, name, detail, children }: Props = $props();
</script>

<!-- The pillars lead here. -->
<section {id} tabindex="-1" aria-label={name}>
	<div>
		<h3>{name}</h3>
		<small>{detail}</small>
	</div>
	<ul class="week">{@render children()}</ul>
</section>

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
		gap: 10px 24px;
		align-items: center;
		padding: 13px 0;
		border-bottom: 1px solid var(--line);
	}

	h3 {
		font: 600 17px/1.45 var(--body);
		overflow-wrap: anywhere;
	}

	small {
		display: block;
	}

	@media (max-width: 820px) {
		section {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
