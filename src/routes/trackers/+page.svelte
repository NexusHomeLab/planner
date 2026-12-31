<script lang="ts">
	import DateField from '#lib/DateField.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import RequestId from '#lib/RequestId.svelte';
	import { describe } from '#lib/format.ts';
	import AreaField from '#lib/AreaField.svelte';
	import { areasOf, mostInUse, noRoom, type Rule, type Tracker } from '#lib/tracker.ts';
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
	const isStar = ({ id }: Tracker) => data.stars.includes(id);
	const inUse = (rule: Rule) =>
		active.filter((tracker) => tracker.rule === rule && !isStar(tracker));
	const groups = $derived([
		{ title: 'Habits', trackers: inUse('at_least'), most: mostInUse.at_least },
		{ title: 'Budgets', trackers: inUse('under') },
		{ title: 'Goals', trackers: inUse('reach'), most: mostInUse.reach },
		{ title: 'Reached goals', trackers: active.filter(isStar) }
	]);
	/** What goes with the tracker that would be deleted. */
	const lost = $derived.by(() => {
		if (!data.asked) return '';
		const { days, steps } = data.asked;
		const parts = [
			...(days ? [`${days} logged ${days === 1 ? 'day' : 'days'}`] : []),
			...(steps ? [`${steps} finished ${steps === 1 ? 'step' : 'steps'}`] : [])
		];
		return parts.length ? `With ${parts.join(' and ')}.` : '';
	});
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
				{#if data.asked?.id === tracker.id}
					<p id="ask">Delete {tracker.name} and everything logged for it? This can’t be undone.</p>
					{#if lost}<small>{lost}</small>{/if}
					<form method="POST" action="?/delete" class="actions" {@attach enhance()}>
						<input type="hidden" name="tracker" value={tracker.id} />
						<button class="button" aria-describedby="ask">Delete for good</button>
						<a
							href={resolve(`/trackers#delete-${tracker.id}`)}
							class="pill"
							aria-describedby="ask"
							{@attach (link: HTMLElement) => link.focus()}
						>
							Keep it
						</a>
					</form>
				{:else}
					<div>
						<a href={resolve('/trackers/[id]', { id: String(tracker.id) })}>{tracker.name}</a>
						<small>{describe(tracker, data.today)}</small>
					</div>
					<form
						method="POST"
						action={tracker.archivedDay ? '?/restore' : '?/archive'}
						class="actions"
						{@attach enhance()}
					>
						<input type="hidden" name="tracker" value={tracker.id} />
						{#if tracker.archivedDay}
							<button class="move" aria-label="Bring back {tracker.name}">Bring back</button>
						{:else}
							<button class="move" aria-label="Archive {tracker.name}">Archive</button>
						{/if}
						<a
							href={resolve(`/trackers?delete=${String(tracker.id)}`)}
							id="delete-{tracker.id}"
							aria-label="Delete {tracker.name}"
							data-sveltekit-reset="false"
						>
							Delete
						</a>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<main class="page narrow">
	<h1>Trackers</h1>
	{#if form?.message}
		<p class="notice" role="alert">{form.message}</p>
	{/if}

	<section>
		<h2>Track something new</h2>
		<nav aria-label="Kind">
			{#each Object.entries(kinds) as [kind, { title, hint }] (kind)}
				<a
					href={resolve(`/trackers?kind=${kind as Kind}`)}
					aria-current={kind === data.kind ? 'true' : undefined}
					data-sveltekit-reset="false"
				>
					<b>{title}</b>
					<small>{hint}</small>
				</a>
			{/each}
		</nav>
		{#if full}<p class="notice">{full}</p>{:else}{#key data.kind}
				<form method="POST" action="?/create&kind={data.kind}" class="fields" {@attach enhance()}>
					<input type="hidden" name="kind" value={data.kind} />
					<RequestId />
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
						<div class="wide">
							<span id="way" class="label">How it goes</span>
							<div class="segments" role="radiogroup" aria-labelledby="way">
								<label><input type="radio" name="way" value="total" checked /> Add up</label>
								<label><input type="radio" name="way" value="number" /> Reach a number</label>
							</div>
						</div>
						<div class="wide start">
							<label for="start">Starts at</label>
							<input
								id="start"
								name="start"
								type="number"
								inputmode="decimal"
								min="0"
								step="any"
								aria-describedby="start-hint"
							/>
							<small id="start-hint">
								For something you measure, such as a weight. The amount is where it should get to,
								up or down.
							</small>
						</div>
						<div>
							<label for="dueDay">By (optional)</label>
							<DateField today={data.today} id="dueDay" name="dueDay" min={data.today} />
						</div>
						<AreaField areas={areasOf(data.trackers)} />
						<div class="wide">
							<label for="steps">Steps, one per line (optional)</label>
							<textarea id="steps" name="steps" rows="3" aria-describedby="hint"></textarea>
							<small id="hint">
								Without an amount, the goal is to finish them all. With one, they’re a checklist.
							</small>
						</div>
					{:else}
						<div>
							<span id="period" class="label">Every</span>
							<div class="segments" role="radiogroup" aria-labelledby="period">
								{#each data.kind === 'budget' ? ['day', 'week', 'month'] : ['day', 'week'] as period (period)}
									<label>
										<input type="radio" name="period" value={period} checked={period === 'day'} />
										{period}
									</label>
								{/each}
							</div>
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
		<details open={data.asked?.archived}>
			<summary>Archived ({archived.length})</summary>
			{@render list(archived)}
		</details>
	{/if}
</main>

<style>
	/* Only a number that's measured has a start. Without JavaScript too. */
	form:not(:has([value='number']:checked)) .start {
		display: none;
	}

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
		display: flex;
		flex-wrap: wrap;
		gap: 0 16px;
		align-items: center;
		justify-content: space-between;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	li > div {
		flex: 1 1 120px;
	}

	li > div a {
		display: block;
		color: inherit;
		font-size: 17px;
		font-weight: 600;
	}

	li p {
		flex: 1 1 100%;
		margin: 4px 0;
		font-weight: 600;
	}

	.actions {
		display: flex;
		gap: 6px;
		align-items: center;
	}

	.actions > :not(.button, .pill) {
		display: grid;
		min-height: 44px;
		padding: 0 6px;
		align-content: center;
		color: var(--mute);
		font-weight: 600;
		--rest: transparent;
	}

	@media (hover: hover) {
		nav a:not([aria-current]):hover {
			box-shadow: inset 0 -3px var(--gold);
		}
	}

	li p ~ .actions {
		flex-basis: 100%;
		margin: 8px 0 4px;
	}

	summary {
		min-height: 44px;
		align-content: center;
		font-weight: 600;
		cursor: pointer;
	}
</style>
