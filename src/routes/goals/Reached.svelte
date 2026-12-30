<script lang="ts">
	import { formatDay } from '#lib/format.ts';
	import { starPath } from '#lib/sky.ts';
	import type { Area } from '#lib/stars.ts';
	import EditLink from '../EditLink.svelte';

	/** The goals that were reached, by area. */
	let { areas, today }: { areas: Area[]; today: string } = $props();
</script>

<section class="page" aria-labelledby="reached">
	<h2 id="reached">Reached</h2>
	<p>
		Each star is a goal you reached. The stars of an area are joined in the order of their dates.
	</p>
	<div>
		{#each areas as { name, stars } (name)}
			<section>
				<h3>{name}</h3>
				<ul>
					{#each stars as { id, name, day } (id)}
						<li>
							<svg viewBox="-12 -12 24 24" aria-hidden="true">
								<path d={starPath(11)} />
							</svg>
							<span>
								<b>{name}</b>
								<small>{day === today ? 'Today' : formatDay(day)}</small>
							</span>
							<EditLink {id} {name} />
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
</section>

<style>
	.page {
		padding-top: 0;
	}

	p {
		margin: 0;
		color: var(--mute);
	}

	div {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
		gap: 36px 44px;
		align-items: start;
		margin-top: 22px;
	}

	div section {
		max-width: 520px;
		margin: 0;
		overflow-wrap: anywhere;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 22px minmax(0, 1fr) auto;
		gap: 10px;
		align-items: center;
		min-height: 56px;
		border-bottom: 1px solid var(--line);
	}

	svg {
		fill: var(--accent);
	}

	b,
	small {
		display: block;
	}
</style>
