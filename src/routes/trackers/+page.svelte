<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { describe } from '#lib/format.ts';
	import { mostInUse, noRoom, type Rule, type Tracker } from '#lib/tracker.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const kinds = {
		habit: { rule: 'at_least', title: 'Habit', hint: 'Do at least an amount', example: 'Stretch' },
		budget: { rule: 'under', title: 'Budget', hint: 'Stay under an amount', example: 'Coffees' },
		goal: { rule: 'reach', title: 'Goal', hint: 'Reach an amount', example: 'Practise guitar' }
	} as const;
	type Kind = keyof typeof kinds;

	const active = $derived(data.trackers.filter((tracker) => !tracker.archivedDay));
	const archived = $derived(data.trackers.filter((tracker) => tracker.archivedDay));
	const inUse = (rule: Rule) => active.filter((tracker) => tracker.rule === rule);
	const groups = $derived([
		{ title: 'Habits', trackers: inUse('at_least'), most: mostInUse.at_least },
		{ title: 'Budgets', trackers: inUse('under') },
		{ title: 'Goals', trackers: inUse('reach'), most: mostInUse.reach }
	]);
	/** Takes the place of the form when there's no room for another one. */
	const full = $derived(noRoom(kinds[data.kind].rule, inUse(kinds[data.kind].rule).length));
</script>

<svelte:head>
	<title>Trackers · Pillar</title>
</svelte:head>

{#snippet list(trackers: Tracker[])}
	<ul>
		{#each trackers as tracker (tracker.id)}
			<li>
				<a href={resolve('/trackers/[id]', { id: String(tracker.id) })}>
					<span>{tracker.name}</span>
					<span class="edit" aria-hidden="true">Edit</span>
				</a>
				<small>{describe(tracker, data.today)}</small>
			</li>
		{/each}
	</ul>
{/snippet}

<main class="page narrow">
	<h1>Trackers</h1>

	<section>
		<h2>Track something new</h2>
		<nav aria-label="Kind">
			{#each Object.entries(kinds) as [kind, { title, hint }] (kind)}
				<a
					href={resolve(`/trackers?kind=${kind as Kind}`)}
					aria-current={kind === data.kind ? 'true' : undefined}
					data-sveltekit-noscroll
				>
					<b>{title}</b>
					<small>{hint}</small>
				</a>
			{/each}
		</nav>
		{#if form?.message}
			<p class="notice" role="alert">{form.message}</p>
		{/if}
		{#if full}<p class="notice">{full}</p>{:else}{#key data.kind}
				<form method="POST" action="?kind={data.kind}" class="fields" {@attach enhance()}>
					<input type="hidden" name="kind" value={data.kind} />
					<div class="wide">
						<label for="name">Name</label>
						<input
							id="name"
							name="name"
							maxlength="30"
							placeholder={kinds[data.kind].example}
							required
						/>
					</div>
					<div>
						<label for="amount">{data.kind === 'budget' ? 'Stay under' : 'Amount'}</label>
						<input
							id="amount"
							name="amount"
							type="number"
							inputmode="decimal"
							min="0.01"
							step="any"
							required={data.kind !== 'goal'}
						/>
					</div>
					<div>
						<label for="unit">Unit</label>
						<input id="unit" name="unit" maxlength="14" placeholder="Any word" list="units" />
						<datalist id="units">
							{#each ['$', 'min', 'cal', 'pages', 'glasses'] as unit (unit)}
								<option value={unit}></option>
							{/each}
						</datalist>
					</div>
					{#if data.kind === 'goal'}
						<div>
							<label for="dueDay">By (optional)</label>
							<input id="dueDay" name="dueDay" type="date" min={data.today} />
						</div>
						<div class="wide">
							<label for="steps">Or named steps, one per line</label>
							<textarea id="steps" name="steps" rows="3" aria-describedby="hint"></textarea>
							<small id="hint">
								With steps, the goal is to finish them all. Leave the amount empty.
							</small>
						</div>
					{:else}
						<div>
							<label for="period">Every</label>
							<select id="period" name="period">
								<option>day</option>
								<option>week</option>
								{#if data.kind === 'budget'}<option>month</option>{/if}
							</select>
						</div>
					{/if}
					{#if data.kind === 'habit'}
						<small class="wide">For every week, the amount is the number of days, up to 7.</small>
					{:else if data.kind === 'budget'}
						<label class="check wide">
							<input type="checkbox" name="missingIsZero" /> Count days without an entry as zero
						</label>
					{/if}
					<button class="button">Start</button>
				</form>
			{/key}{/if}
	</section>

	{#each groups as { title, trackers, most } (title)}
		{#if trackers.length}
			<section>
				<div class="head">
					<h2>{title}</h2>
					{#if most}<b>{trackers.length} of {most} in use</b>{/if}
				</div>
				{@render list(trackers)}
			</section>
		{/if}
	{/each}

	{#if archived.length}
		<details>
			<summary>Archived ({archived.length})</summary>
			{@render list(archived)}
		</details>
	{/if}
</main>

<style>
	nav {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
		margin: 16px 0;
	}

	nav a {
		display: grid;
		align-content: start;
		padding: 10px 14px;
		border: 1px solid var(--edge);
		border-radius: var(--radius);
		color: inherit;
		text-decoration: none;
	}

	nav a[aria-current] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}

	nav a[aria-current] small {
		color: inherit;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		padding: 4px 0 12px;
		border-bottom: 1px solid var(--line);
	}

	li a {
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		min-height: 44px;
		color: inherit;
		font-weight: 600;
		overflow-wrap: anywhere;
		text-decoration: none;
	}

	.edit {
		flex: none;
		text-decoration: underline;
	}

	summary {
		min-height: 44px;
		align-content: center;
		font-weight: 600;
		cursor: pointer;
	}
</style>
