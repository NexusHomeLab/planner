<script lang="ts">
	import type { Snippet } from 'svelte';
	import { drawTemple, stonesLaid } from './temple.ts';

	interface Props {
		pillars: {
			id: number;
			name: string;
			/** Says the same as the pillar. */
			text: string;
			/** Of the target, from 0. */
			share: number;
			done: boolean;
			/** The id of the field or row to go to. */
			target: string;
		}[];
		/** Whether all habits are done, also the ones without a pillar. Then the roof is there. */
		finished: boolean;
		stones?: number;
		/** Below the temple when it has no pillars. */
		empty?: Snippet;
	}
	let { pillars, finished, stones = 10, empty }: Props = $props();

	const wide = $derived(drawTemple(pillars.length, stones, true));
	const narrow = $derived(drawTemple(pillars.length, stones, false));
	const columns = ({ side, slot }: typeof wide) =>
		`${side}fr repeat(${pillars.length}, minmax(0, ${slot}fr)) ${side}fr`;

	/** The link works by itself. This also puts the cursor in the field. */
	function focus(event: MouseEvent, id: string) {
		const target = document.getElementById(id);
		if (!target) return;
		event.preventDefault();
		target.focus({ preventScroll: true });
		target.scrollIntoView({ block: 'center' });
	}
</script>

{#snippet motto({ x, y, length, size }: typeof wide.motto)}
	<text {x} {y} dy=".355em" text-anchor="middle" textLength={length} font-size={size}>
		AD ASTRA PER ASPERA
	</text>
{/snippet}

<!-- Everything is drawn in bronze lines, with the marble on top of it. The names below say the same in words. -->
{#snippet drawing(t: typeof wide, size: 'wide' | 'narrow')}
	<svg class={size} viewBox="0 0 {t.width} {t.height}" aria-hidden="true">
		<defs>
			<linearGradient id="{size}-across">
				<stop offset="0" stop-color="var(--stone-2)" />
				<stop offset=".3" stop-color="var(--stone-1)" />
				<stop offset="1" stop-color="var(--stone-4)" />
			</linearGradient>
			<linearGradient id="{size}-down" x2="0" y2="1">
				<stop offset="0" stop-color="var(--stone-1)" />
				<stop offset="1" stop-color="var(--stone-3)" />
			</linearGradient>
			<g id="{size}-shaft">
				{#each t.strips as { d, light }, i (i)}
					<path
						{d}
						class="strip"
						style:color="color-mix(in srgb, var(--stone-1) {light * 100}%, var(--stone-5))"
					/>
				{/each}
			</g>
			{#each t.stones as { y, height }, i (i)}
				<!-- A little higher, so nothing shines through between two stones. -->
				<clipPath id="{size}-stone-{i}">
					<rect x={-t.half - 1} y={y - 0.4} width={t.half * 2 + 2} height={height + 0.4} />
				</clipPath>
			{/each}
		</defs>

		{#each t.sky as { x, y, r }, i (i)}
			<circle cx={x} cy={y} {r} class="star" />
		{/each}

		<g class="lines">
			<path d={t.gable + t.inner + t.cornice + t.teeth + t.frieze + t.beam + t.walls} />
			<path d={t.star} />
		</g>
		<g class="motto">{@render motto(t.motto)}</g>
		{#each pillars as { id, share, done }, i (id)}
			<g transform="translate({t.pillars[i]} 0)">
				<path class="lines" d={t.lines + t.top.ring + t.top.bowl + t.top.plate + t.foot} />
				{#each t.stones as { y, height }, stone (stone)}
					<g
						class={['stone', { off: stone >= stonesLaid(share, stones) }]}
						style:transition-delay="{stone * 45}ms"
					>
						{#if stone === 0}<path d={t.foot} fill="url(#{size}-across)" />{/if}
						<use href="#{size}-shaft" clip-path="url(#{size}-stone-{stone})" />
						{#if stone > 0 && (stones < 10 || stone % 2 === 0)}
							<path
								class="joint"
								d="M{-t.half} {y + height}H{t.half}"
								clip-path="url(#{size}-stone-{stone})"
							/>
						{/if}
					</g>
				{/each}
				<g class={['stone', { off: !done }]} style:transition-delay="{stones * 45}ms">
					<path class="ring" d={t.top.ring} />
					<path d={t.top.bowl + t.top.plate} fill="url(#{size}-across)" />
				</g>
			</g>
		{/each}
		<g class={['stone', { off: !finished }]} style:transition-delay="{stones * 45}ms">
			<path d={t.gable + t.cornice} fill="url(#{size}-down)" />
			<path d={t.inner} class="shade" />
			<path d={t.star} class="ring" />
			<path d={t.behindTeeth} class="dark" />
			<path d={t.teeth + t.frieze} class="light" />
			<path d={t.beam + t.walls} class="middle" />
			<g class="carved">{@render motto(t.motto)}</g>
		</g>
	</svg>
{/snippet}

<div class="temple">
	{@render drawing(wide, 'wide')}
	{@render drawing(narrow, 'narrow')}
	{#if pillars.length}
		<ul style:--wide={columns(wide)} style:--narrow={columns(narrow)}>
			{#each pillars as { id, name, text, done, target } (id)}
				<li>
					<a href="#{target}" onclick={(event) => focus(event, target)}>
						<b>{name}</b>
						<span class={{ done }}>{text}</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p>{@render empty?.()}</p>
	{/if}
</div>

<style>
	.temple {
		max-width: 1000px;
		margin: auto;
		padding: 0 28px 14px;
	}

	svg {
		display: block;
		width: 100%;
		overflow: visible;
	}

	.narrow {
		display: none;
	}

	.star {
		fill: var(--marble);
		opacity: 0.6;
	}

	.lines {
		fill: none;
		stroke: var(--bronze-line);
		stroke-width: 0.9;
		opacity: 0.62;
	}

	text {
		font-family: var(--head);
	}

	.motto {
		fill: var(--bronze);
	}

	.carved {
		fill: var(--porphyry-bottom);
	}

	.stone {
		transition: opacity 0.45s ease-out;
	}

	.off {
		opacity: 0;
	}

	.strip {
		fill: currentColor;
		stroke: currentColor;
		stroke-width: 0.35;
	}

	.joint {
		stroke: var(--stone-5);
		opacity: 0.6;
	}

	.ring {
		fill: var(--bronze-ring);
	}

	.light {
		fill: var(--stone-1);
	}

	.middle {
		fill: var(--stone-2);
	}

	.shade {
		fill: var(--stone-3);
	}

	.dark {
		fill: var(--stone-4);
	}

	ul {
		display: grid;
		grid-template-columns: var(--wide);
		margin: 0;
		padding: 8px 0 0;
		list-style: none;
		text-align: center;
	}

	li:first-child {
		grid-column-start: 2;
	}

	a {
		display: block;
		min-height: 48px;
		padding: 0 4px;
		border-radius: var(--radius);
		color: inherit;
		line-height: 1.25;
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

	p {
		margin: 0;
		padding-top: 8px;
		text-align: center;
	}

	@media (max-width: 760px) {
		.temple {
			max-width: 520px;
			padding-inline: 8px;
		}

		.wide {
			display: none;
		}

		.narrow {
			display: block;
		}

		ul {
			grid-template-columns: var(--narrow);
		}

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
