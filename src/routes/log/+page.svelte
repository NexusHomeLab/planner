<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { localDay } from '#lib/day.ts';
	import { formatClock, formatNear, formatWeekday } from '#lib/format.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import { logKinds, type LogEntry, type LogKind } from '#lib/log.ts';
	import Toast from '#lib/Toast.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isToday = $derived(data.day === data.today);

	/** With the year if it's another one. */
	const titleOf = (day: string) => {
		const year = day.slice(0, 4);
		return formatWeekday(day) + (year === data.today.slice(0, 4) ? '' : ` ${year}`);
	};

	/** Where a to-do is now, or when an entry was written, unless that was on a later day. */
	function detail({ todo, time, day }: LogEntry): string {
		if (todo?.finishedDay) return `Done ${formatNear(todo.finishedDay, data.today)}`;
		if (todo) return todo.inBacklog ? 'In backlog' : 'On your list';
		return localDay(new Date(time), data.timeZone) === day ? formatClock(time, data.timeZone) : '';
	}
</script>

<svelte:head>
	<title>Log · Pillar</title>
</svelte:head>

{#snippet bullet(kind: LogKind, finished = false)}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		{#if kind === 'note'}
			<path d="M7 12h10" />
		{:else if kind === 'event'}
			<circle cx="12" cy="12" r="5" />
		{:else if finished}
			<path d="M7 7l10 10M17 7L7 17" />
		{:else}
			<circle cx="12" cy="12" r="2" class="dot" />
		{/if}
	</svg>
	<span class="spoken">{logKinds[kind]}:</span>
{/snippet}

<main class="page narrow">
	<div class="head">
		<h1>{titleOf(data.day)}</h1>
		<form method="GET" action={resolve('/log')} class="pick">
			<label for="day">Pick a day</label>
			<input id="day" name="day" type="date" min="2000-01-01" max={data.today} required />
			<button class="pill">Open</button>
			{#if !isToday}<a class="pill" href={resolve('/log')}>Today</a>{/if}
		</form>
	</div>
	<p>Anything worth keeping about the day.</p>
	<form
		method="POST"
		action="?/add{isToday ? '' : `&day=${data.day}`}"
		{@attach enhance(keepFocus())}
	>
		<input type="hidden" name="day" value={data.day} />
		<fieldset>
			<legend class="spoken">Kind of entry</legend>
			{#each Object.entries(logKinds) as [kind, name] (kind)}
				<label class="kind">
					<input type="radio" name="kind" value={kind} checked={kind === 'note'} />
					{name}
				</label>
			{/each}
		</fieldset>
		<div class="add">
			<input
				name="text"
				maxlength="500"
				aria-label="New entry"
				placeholder="Write an entry"
				autocomplete="off"
				required
			/>
			<button class="pill">Add</button>
		</div>
	</form>

	{#each data.days as { day, entries, moodNote }, i (day)}
		<section aria-label={titleOf(day)}>
			{#if i}<h2>{titleOf(day)}</h2>{/if}
			<ul>
				{#each entries as entry (entry.id)}
					<li>
						{@render bullet(entry.kind, Boolean(entry.todo?.finishedDay))}
						<a
							href={entry.todo
								? resolve('/todos/[id]', { id: `${entry.todo.id}` })
								: resolve('/log/[id]', { id: `${entry.id}` })}
						>
							{entry.text}
						</a>
						<small>{detail(entry)}</small>
					</li>
				{/each}
				{#if moodNote}
					<li>
						{@render bullet('note')}
						<a
							href={day === data.today
								? resolve('/(today)#mood')
								: resolve(`/(today)?day=${day}#mood`)}
						>
							{moodNote}
						</a>
						<small>From Mood</small>
					</li>
				{/if}
			</ul>
			{#if !entries.length && !moodNote}<p>Nothing written.</p>{/if}
		</section>
	{/each}

	{#if data.next}
		<a class="pill older" href={resolve(`/log?day=${data.next}`)}>Earlier days</a>
	{/if}
</main>

<Toast message={form?.message} />

<style>
	fieldset {
		display: flex;
		gap: 8px;
		margin: 0 0 10px;
		padding: 0;
		border: 0;
	}

	.kind {
		position: relative;
		display: grid;
		min-height: 44px;
		margin: 0;
		padding: 0 16px;
		place-items: center;
		border: 1px solid var(--edge);
		border-radius: var(--radius);
		font-weight: 600;
		cursor: pointer;
	}

	.kind input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}

	.kind:has(:checked) {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}

	.kind:has(:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.add {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 84px;
		gap: 8px;
	}

	.page > section {
		margin: 0;
	}

	.page > section + section {
		margin-top: 24px;
	}

	h2 {
		margin: 0;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 26px minmax(0, 1fr) auto;
		gap: 0 8px;
		align-items: center;
		min-height: 50px;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	li a {
		padding: 11px 0;
		color: inherit;
		text-decoration: none;
	}

	li a:hover {
		text-decoration: underline;
	}

	svg {
		width: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
	}

	.dot {
		fill: currentColor;
	}

	p {
		margin: 0;
		color: var(--mute);
	}

	.pick {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		margin-top: 8px;
	}

	.older {
		justify-self: start;
		margin-top: 16px;
	}

	.pick label {
		margin: 0;
	}

	.pick input {
		width: auto;
	}

	.spoken {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
