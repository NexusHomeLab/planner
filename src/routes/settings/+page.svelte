<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatTime } from '#lib/format.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import { scoreSets } from '#lib/scores.ts';
	import { themes } from '#lib/theme.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** `America/New_York` is `New York` under `America`. */
	const regions = $derived(
		Object.groupBy(data.timeZones, (zone) => (zone.includes('/') ? zone.split('/')[0] : 'Other'))
	);
	const nameOf = (zone: string) => zone.slice(zone.indexOf('/') + 1).replaceAll('_', ' ');
</script>

<svelte:head>
	<title>Settings · Pillar</title>
</svelte:head>

{#snippet file(name: string, title: string, type: string)}
	<li>
		<a href={resolve('/settings/export/[file]', { file: name })} class="pill" download>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
			</svg>
			{title}
			<small>{type}</small>
		</a>
	</li>
{/snippet}

<main class="page narrow">
	<div class="person">
		<div>
			<h1>Settings</h1>
			<p>Signed in as <b>{data.username}</b></p>
		</div>
		<form method="POST" action="/logout">
			<button class="pill" aria-label="Log out {data.username}">Log out</button>
		</form>
	</div>

	<section>
		<h2 id="colours">Colours</h2>
		<p>Only for this device. Auto follows the device’s own setting.</p>
		<!-- Not enhanced: the page has to load again to get the other colours. -->
		<form method="POST" action="/theme" class="segments" role="group" aria-labelledby="colours">
			{#each themes as theme (theme)}
				<button name="theme" value={theme} aria-pressed={data.theme === theme}>
					{theme[0].toUpperCase() + theme.slice(1)}
				</button>
			{/each}
		</form>
	</section>

	<section>
		<h2 id="scores">Colours of the scores</h2>
		<p>For your moods from 1 to 10, on every device. Past days change too.</p>
		<form method="POST" action="?/setScoreSet" class="sets" {@attach enhance(keepFocus())}>
			{#each Object.entries(scoreSets) as [set, name] (set)}
				<button name="set" value={set} aria-pressed={data.scoreSet === set} class="set">
					<span class="swatches" data-scores={set} aria-hidden="true">
						{#each { length: 10 }, i (i)}
							<i style:background="var(--score-{i + 1})" style:color="var(--on-score-{i + 1})">
								{i + 1}
							</i>
						{/each}
					</span>
					{name}
				</button>
			{/each}
		</form>
	</section>

	<section>
		<h2><label for="time-zone">Time zone</label></h2>
		<p>It’s {formatTime(data.now, data.timeZone)} in {data.timeZone.replaceAll('_', ' ')}.</p>
		<form
			method="POST"
			action="?/setTimeZone"
			class="zone"
			{@attach enhance(
				() =>
					({ update }) =>
						update({ reset: false })
			)}
		>
			<select
				id="time-zone"
				name="timeZone"
				value={data.timeZone}
				aria-describedby="time-zone-effect"
			>
				{#each Object.entries(regions) as [region, zones] (region)}
					<optgroup label={region}>
						{#each zones as zone (zone)}<option value={zone}>{nameOf(zone)}</option>{/each}
					</optgroup>
				{/each}
			</select>
			<button class="button">Save</button>
		</form>
		<p role="status">{form && 'saved' in form ? 'Saved.' : ''}</p>
		{#if form?.message}
			<p class="notice" role="alert">{form.message}</p>
		{/if}
		<p id="time-zone-effect">
			<small>This decides when a new day starts. Days you logged keep their date.</small>
		</p>
	</section>

	<section>
		<h2>Access keys</h2>
		<p>A key lets another app or an assistant use your data without your password.</p>
		<div class="links">
			<a href={resolve('/settings/keys')} class="pill">Access keys</a>
			<a href={resolve('/settings/keys/activity')} class="pill">What your keys did</a>
		</div>
	</section>

	<section>
		<h2>Invitations</h2>
		<p>A link lets someone else create their own account here.</p>
		<div class="links">
			<a href={resolve('/settings/invitations')} class="pill">Invite someone</a>
		</div>
	</section>

	<section>
		<h2>Your data</h2>
		<p>Download all of it in one file, or one part to open in a spreadsheet.</p>
		<ul>
			{@render file('everything.json', 'Everything', 'JSON')}
			{#each data.sheets as { sheet, title } (sheet)}
				{@render file(`${sheet}.csv`, title, 'CSV')}
			{/each}
		</ul>
	</section>

	<section>
		<h2>Delete all your data</h2>
		<p>
			Starts over with an empty Pillar. The next page says what goes, and asks for your password.
		</p>
		<div class="links">
			<a href={resolve('/settings/delete')} class="button danger">Delete all your data</a>
		</div>
	</section>
</main>

<style>
	.person {
		display: flex;
		gap: 16px;
		align-items: center;
		justify-content: space-between;
	}

	section {
		padding-top: 28px;
		border-top: 1px solid var(--line);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
		gap: 8px;
		margin: 14px 0 0;
		padding: 0;
		list-style: none;
	}

	li a {
		grid-template-columns: 20px minmax(0, 1fr) auto;
		gap: 10px;
		width: 100%;
		min-height: 52px;
		background: var(--card);
	}

	/* All of it, so over the whole width. */
	li:first-child {
		grid-column: 1 / -1;
	}

	svg {
		width: 20px;
		fill: none;
		stroke: var(--accent);
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	p {
		margin: 8px 0 0;
		overflow-wrap: anywhere;
	}

	.segments {
		width: fit-content;
		margin-top: 14px;
	}

	.sets {
		display: grid;
		gap: 8px;
		max-width: 480px;
		margin-top: 14px;
	}

	.set {
		display: grid;
		gap: 8px;
		padding: 12px;
		border: 1px solid var(--edge);
		border-radius: var(--radius);
		font-weight: 600;
		text-align: left;
	}

	.set[aria-pressed='true'] {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px var(--accent);
	}

	@media (hover: hover) {
		.set:not([aria-pressed='true']):hover {
			box-shadow: inset 0 -3px var(--gold);
		}
	}

	.swatches {
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 1fr));
		gap: 2px;
	}

	.swatches i {
		font-style: normal;
		line-height: 32px;
		text-align: center;
	}

	.zone {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 14px;
		align-items: center;
		margin-top: 14px;
	}

	select {
		flex: 1 1 200px;
		max-width: 400px;
	}

	[role='status']:empty {
		margin: 0;
	}

	h2 label {
		margin: 0;
		font-weight: inherit;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 14px;
	}
</style>
