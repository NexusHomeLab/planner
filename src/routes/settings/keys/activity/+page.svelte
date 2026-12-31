<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDay, formatTime } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const actions = {
		list_trackers: 'Read trackers',
		read_day: 'Read day',
		read_progress: 'Read progress',
		log_amount: 'Log amount',
		log_step: 'Log step',
		log_mood: 'Log mood',
		create_tracker: 'Create tracker',
		edit_tracker: 'Edit tracker',
		archive_tracker: 'Archive tracker',
		delete_tracker: 'Delete tracker',
		delete_mood: 'Delete mood',
		edit_labels: 'Edit feelings or tags',
		set_weekly_change: 'Set the change for the week',
		list_todos: 'Read to-dos',
		create_todo: 'Add to-do',
		edit_todo: 'Edit to-do',
		finish_todo: 'Finish to-do',
		read_suggestions: 'Read suggestions',
		suggest: 'Suggest'
	} as const;

	const fields: Record<string, string> = {
		amount: 'Amount',
		finished: 'Finished on',
		value: 'Mood',
		feelings: 'Feelings',
		tags: 'Tags',
		kind: 'Kind',
		name: 'Name',
		unit: 'Unit',
		period: 'Every',
		target: 'Target',
		dueDay: 'By',
		steps: 'Steps',
		start: 'Starts at',
		missingIsZero: 'Counts missing days as zero',
		archivedDay: 'Archived on',
		finishedDay: 'Finished on',
		minutes: 'Minutes',
		backlog: 'In the backlog',
		daysLogged: 'Logged days'
	};

	type Changes = NonNullable<PageProps['data']['entries'][number]['changes']>;
	/** Leaves out what stayed the same, unless everything did. */
	const worthShowing = (changes: Changes) => {
		const changed = changes.filter(({ before, after }) => before !== after);
		return changed.length ? changed : changes.filter(({ after }) => after !== null);
	};
</script>

<svelte:head>
	<title>What your keys did · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>What your keys did</h1>
	<p>
		Apps and assistants with one of your <a href={resolve('/settings/keys')}>access keys</a>, newest
		first. Entries are kept for 90 days.
	</p>

	<div class="segments" role="group" aria-label="Show">
		<a href={resolve('/settings/keys/activity')} aria-current={data.reads ? undefined : 'true'}>
			Changes and refusals
		</a>
		<a
			href={resolve('/settings/keys/activity?show=all')}
			aria-current={data.reads ? 'true' : undefined}
		>
			Reading too
		</a>
	</div>

	<section>
		{#if data.entries.length}
			<ul>
				{#each data.entries as entry (entry.id)}
					<li>
						<div class="head">
							<h2>{actions[entry.action]}{entry.about ? `: ${entry.about}` : ''}</h2>
							{#if entry.outcome === 'refused'}<strong>Refused</strong>{/if}
						</div>
						{#if entry.day}<p>For {formatDay(entry.day)}</p>{/if}
						{#each worthShowing(entry.changes ?? []) as { field, before, after } (field)}
							<p>
								{fields[field] ?? field}:
								{#if before === after}
									{after ?? 'none'}, unchanged
								{:else}
									{before ?? 'none'} → <b>{after ?? 'none'}</b>
								{/if}
							</p>
						{/each}
						{#if entry.note}<p>A note was sent. Its text isn’t recorded.</p>{/if}
						{#if entry.reason}<p>Reason: {entry.reason}</p>{/if}
						{#if entry.sent}<p>Sent: {entry.sent}</p>{/if}
						<small>
							<time datetime={new Date(entry.time).toISOString()}>
								{formatTime(entry.time, data.timeZone)}
							</time>
							with {entry.keyName}
						</small>
					</li>
				{/each}
			</ul>
		{:else}
			<p>Nothing here.</p>
		{/if}
	</section>

	{#if data.older || !data.first}
		<nav aria-label="Entries" class="head">
			{#if !data.first}
				<a class="quiet" href={resolve(`/settings/keys/activity${data.reads ? '?show=all' : ''}`)}>
					Newest
				</a>
			{/if}
			{#if data.older}
				<a
					class="quiet"
					href={resolve(
						`/settings/keys/activity?${data.reads ? 'show=all&' : ''}before=${String(data.older)}`
					)}
				>
					Older
				</a>
			{/if}
		</nav>
	{/if}
</main>

<style>
	p {
		margin: 0;
	}

	.page a:not(.segments a) {
		color: inherit;
	}

	.segments {
		justify-self: start;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 16px 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	li:first-child {
		padding-top: 0;
	}

	li h2 {
		font: 600 18px var(--body);
	}

	li strong {
		padding: 2px 12px;
		border-radius: var(--radius);
		background: var(--soft);
		font-size: 14px;
	}

	.quiet {
		min-height: 44px;
		align-content: center;
	}
</style>
