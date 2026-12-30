<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import Steps from '#lib/Steps.svelte';

	/** The dark top of Today: what's shown, the ways to another day or week, and the temple. */
	interface Props {
		title: string;
		view: 'day' | 'week';
		day: string;
		today: string;
		/** A day in what comes before and after. Null where there's nothing to open. */
		before: string | null;
		after: string | null;
		/** Below the title. */
		summary?: string;
		children: Snippet;
	}
	let { title, view, day, today, before, after, summary, children }: Props = $props();

	/** Today isn't in the address, or it would still be there tomorrow. */
	const dayLink = (day: string) => (day === today ? resolve('/') : resolve(`/?day=${day}`));
	const weekLink = (day: string) =>
		day === today ? resolve('/week') : resolve(`/week?day=${day}`);
</script>

<div class="porphyry top">
	<div class="inside">
		<div>
			<h1>{title}</h1>
			{#if summary}<p>{summary}</p>{/if}
		</div>
		<div class="ways">
			<nav aria-label="Show">
				<a href={dayLink(day)} aria-current={view === 'day' ? 'true' : undefined}>Day</a>
				<a href={weekLink(day)} aria-current={view === 'week' ? 'true' : undefined}>Week</a>
			</nav>
			<div class="days">
				{#if before}
					<a
						href={view === 'day' ? dayLink(before) : weekLink(before)}
						class="arrow"
						aria-label="Previous {view}"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
					</a>
				{/if}
				<a href={resolve(`/progress?day=${day}#month`)} class="pick">
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4" />
					</svg>
					<span>Pick a {view}</span>
				</a>
				{#if after}
					<a
						href={view === 'day' ? dayLink(after) : weekLink(after)}
						class="arrow"
						aria-label="Next {view}"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
					</a>
				{/if}
			</div>
		</div>
	</div>
	{@render children()}
</div>
<Steps />

<style>
	.top {
		background: linear-gradient(var(--porphyry-top), var(--porphyry-bottom));
	}

	.inside {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		align-items: end;
		justify-content: space-between;
		max-width: 1120px;
		margin: auto;
		padding: 18px 28px 0;
	}

	h1 {
		font-size: clamp(34px, 4.2vw, 50px);
	}

	p {
		margin: 8px 0 0;
		font-size: 17px;
	}

	.ways,
	.days,
	nav {
		display: flex;
		align-items: center;
	}

	.ways {
		gap: 22px;
	}

	nav {
		gap: 20px;
	}

	nav a {
		display: grid;
		min-width: 32px;
		min-height: 44px;
		place-items: center;
		border-block: 2px solid transparent;
		color: var(--mute);
		font-weight: 600;
		text-decoration: none;
	}

	nav a[aria-current] {
		border-bottom-color: var(--accent);
		color: inherit;
	}

	.pick {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 44px;
		padding: 0 12px;
		border-radius: var(--radius);
		color: inherit;
		font-weight: 550;
		text-decoration: none;
	}

	.pick:hover {
		background: var(--soft);
	}

	.pick svg {
		width: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
	}

	@media (max-width: 820px) {
		.inside {
			padding: 4px 20px 8px;
		}

		.ways {
			width: 100%;
			justify-content: space-between;
		}

		.days {
			margin-right: -10px;
		}

		/* Only for screen readers, so the row fits. */
		.pick span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
</style>
