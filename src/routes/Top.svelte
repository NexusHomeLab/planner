<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import Arrow from '#lib/Arrow.svelte';
	import Steps from '#lib/Steps.svelte';

	/** The dark top of Today, its week and the goals: what's shown, the ways to another day or week, and the picture. */
	interface Props {
		title: string;
		view: 'day' | 'week' | 'goals';
		day: string;
		today: string;
		/** A day in what comes before and after. Null where there's nothing to open. */
		before?: string | null;
		after?: string | null;
		/** Whether someone came to the goals from the week, so that's where Habits goes back to. */
		fromWeek?: boolean;
		/** Below the title. */
		summary?: string;
		/** How many things weren't logged yesterday. */
		missing?: number;
		children: Snippet;
	}
	let {
		title,
		view,
		day,
		today,
		before,
		after,
		fromWeek,
		summary,
		missing = 0,
		children
	}: Props = $props();

	/** Today isn't in the address, or it would still be there tomorrow. */
	const dayLink = (day: string) =>
		day === today ? resolve('/(today)') : resolve(`/(today)?day=${day}`);
	const weekLink = (day: string) =>
		day === today ? resolve('/week') : resolve(`/week?day=${day}`);
	const link = $derived(view === 'day' ? dayLink : weekLink);
	/** What the shown day or week is called while it's the current one. Nothing comes after that. */
	const now = $derived(after ? undefined : view === 'day' ? 'Today' : 'This week');
</script>

<div class="porphyry top">
	<div class="inside">
		<div>
			<h1>{title}</h1>
			{#if summary}<p>{summary}</p>{/if}
			{#if missing}<a href="#yesterday" class="missing">{missing} missing from yesterday</a>{/if}
		</div>
		<div class="ways">
			<nav class="segments" aria-label="Habits or goals">
				<a
					href={view === 'week' || fromWeek ? weekLink(day) : dayLink(day)}
					aria-current={view === 'goals' ? undefined : 'true'}
				>
					Habits
				</a>
				<a
					href={view === 'week' ? resolve('/goals?from=week') : resolve('/goals')}
					aria-current={view === 'goals' ? 'true' : undefined}
				>
					Goals
				</a>
			</nav>
			{#if view !== 'goals'}
				<div class="period">
					<nav class="views" aria-label="Show">
						<a href={dayLink(day)} aria-current={view === 'day' ? 'true' : undefined}>Day</a>
						<a href={weekLink(day)} aria-current={view === 'week' ? 'true' : undefined}>Week</a>
					</nav>
					<div class="days">
						<Arrow to="previous" href={before && link(before)} label="Previous {view}" />
						<a
							href={resolve(`/progress?day=${day}#month`)}
							class={['pick', { now }]}
							aria-label={now ? `${now}, pick a ${view}` : undefined}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M4 6h16v14H4zM4 10.5h16M8.5 3v4M15.5 3v4" />
							</svg>
							<span>{now ?? `Pick a ${view}`}</span>
						</a>
						<Arrow to="next" href={after && link(after)} label="Next {view}" />
					</div>
				</div>
			{/if}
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
		align-items: start;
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

	.missing {
		display: inline-grid;
		min-height: 44px;
		align-items: center;
		color: var(--bronze);
	}

	.ways {
		display: grid;
		gap: 10px;
		justify-items: end;
	}

	.segments {
		border-color: color-mix(in srgb, var(--accent) 50%, transparent);
	}

	.segments a {
		padding: 0 24px;
	}

	.period,
	.days,
	.views {
		display: flex;
		align-items: center;
	}

	.period {
		gap: 22px;
	}

	.views {
		gap: 20px;
	}

	.views a {
		display: grid;
		min-width: 32px;
		min-height: 44px;
		place-items: center;
		border-block: 2px solid transparent;
		color: var(--mute);
		font-weight: 600;
		text-decoration: none;
		transition: border-color 0.15s;
	}

	.views a[aria-current] {
		border-bottom-color: var(--accent);
		color: inherit;
	}

	.pick {
		display: flex;
		gap: 8px;
		align-items: center;
		justify-content: center;
		/* Wide enough for each of its texts, so the arrows keep their place. */
		min-width: calc(5.6em + 54px);
		min-height: 44px;
		padding: 0 12px;
		border-radius: var(--radius);
		color: inherit;
		font-weight: 550;
		text-decoration: none;
	}

	.now {
		color: var(--accent);
	}

	.pick:hover {
		background: var(--soft);
	}

	@media (hover: hover) {
		.views a:not([aria-current]):hover {
			border-bottom-color: var(--gold);
		}

		.pick:hover {
			box-shadow: inset 0 -3px var(--gold);
		}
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

		/* Above the title, because that can take one line or two. */
		.ways {
			order: -1;
			width: 100%;
			gap: 4px;
			justify-items: stretch;
		}

		.segments a {
			flex: 1;
		}

		.period {
			justify-content: space-between;
		}

		.days {
			margin-right: -10px;
		}

		.pick {
			min-width: calc(5.6em + 42px);
			padding: 0 6px;
		}
	}

	@media (max-width: 359px) {
		.pick {
			min-width: 0;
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
