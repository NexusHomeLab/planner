<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatTime } from '#lib/format.ts';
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

<main class="page">
	<div>
		<h1>Settings</h1>
		<p>Signed in as <b>{data.username}</b></p>
	</div>

	<form method="POST" action="/logout">
		<button class="pill">Log out {data.username}</button>
	</form>

	<section class="card">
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

	<section class="card">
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
		<p role="status">{form?.saved ? 'Saved.' : ''}</p>
		{#if form?.message}
			<p class="notice" role="alert">{form.message}</p>
		{/if}
		<p id="time-zone-effect">
			<small>This decides when a new day starts. Days you logged keep their date.</small>
		</p>
	</section>

	<section class="card">
		<h2>Access keys</h2>
		<p>A key lets another app or an assistant use your data without your password.</p>
		<div class="links">
			<a href={resolve('/settings/keys')} class="pill">Access keys</a>
			<a href={resolve('/settings/keys/activity')} class="pill">What your keys did</a>
		</div>
	</section>
</main>

<style>
	p {
		margin: 8px 0 0;
		overflow-wrap: anywhere;
	}

	.segments {
		width: fit-content;
		margin-top: 14px;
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
