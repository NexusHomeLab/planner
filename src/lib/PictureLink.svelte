<script lang="ts">
	/** The name below a pillar, an arch or a road, which leads to its numbers. The text says the same as the picture. */
	interface Props {
		name: string;
		text: string;
		done: boolean;
		/** The id of what to go to. */
		target: string;
	}
	let { name, text, done, target }: Props = $props();

	/** The link works by itself. This also puts the cursor in the field. */
	function focus(event: MouseEvent) {
		const element = document.getElementById(target);
		if (!element) return;
		event.preventDefault();
		element.focus({ preventScroll: true });
		element.scrollIntoView({ block: 'center' });
	}
</script>

<a href="#{target}" onclick={focus}>
	<b>{name}</b>
	<span class={{ done }}>{text}</span>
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

	a:hover {
		background: var(--soft);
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

	.done {
		color: var(--bronze);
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
	}
</style>
