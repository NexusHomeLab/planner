<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { allows, levels, levelsFor, parts, type Access, type Part } from '#lib/access.ts';
	import { formatDay } from '#lib/format.ts';
	import { oneAtATime } from '#lib/one-at-a-time.ts';
	import RequestId from '#lib/RequestId.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const hints: Record<Part, string> = {
		habits: 'level-hint tracker-hint',
		budgets: 'level-hint tracker-hint',
		mood: 'level-hint mood-hint',
		notes: 'level-hint notes-hint',
		todos: 'level-hint todos-hint',
		suggestions: 'level-hint suggestions-hint'
	};

	/** Only what the key can use. */
	const allowed = (access: Access) =>
		(Object.keys(parts) as Part[]).filter((part) => allows(access[part], 'read'));
</script>

<svelte:head>
	<title>Access keys · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>Access keys</h1>
	<p>A key lets another app or an assistant use your data without your password.</p>
	<div class="links">
		<a class="pill" href={resolve('/settings/keys/activity')}>What your keys did</a>
		<a class="pill" href={resolve('/settings')}>Back to Settings</a>
	</div>

	{#if form?.message}
		<p class="notice" role="alert">{form.message}</p>
	{/if}
	{#if form?.created}
		<section class="card" role="status">
			<h2>Copy the key for {form.created.name}</h2>
			<p>This is the only time it’s shown. Anyone who has it can use it.</p>
			<code>{form.created.key}</code>
		</section>
	{/if}

	<section>
		<h2>New key</h2>
		<form method="POST" action="?/create" class="fields" {@attach enhance(oneAtATime())}>
			<RequestId />
			<div class="wide">
				<label for="name">Name</label>
				<input id="name" name="name" maxlength="30" placeholder="iPhone shortcut" required />
			</div>
			{#each Object.keys(parts) as Part[] as part (part)}
				<div>
					<label for={part}>{parts[part]}</label>
					<select id={part} name={part} aria-describedby={hints[part]}>
						{#each levelsFor(part) as level (level)}
							<option value={level}>{levels[level]}</option>
						{/each}
					</select>
				</div>
			{/each}
			<small id="level-hint" class="wide">
				You aren’t asked before something is changed or deleted. It’s listed under “What your keys
				did”.
			</small>
			<small id="tracker-hint" class="wide">
				<b>Habits, goals and budgets.</b> Change: start, edit and archive them. Delete: remove them with
				everything you logged. That can’t be undone, so make a backup first.
			</small>
			<small id="mood-hint" class="wide">
				<b>Mood, feelings and tags.</b> Change: edit your lists of feelings and tags. Delete: remove
				a day’s mood. Its note goes too, so that also needs “{levels.log}” for written notes.
			</small>
			<small id="notes-hint" class="wide">
				<b>Written notes.</b> Log: write or empty the line you add to a mood. Change: set your change
				for the week. Delete: clear it.
			</small>
			<small id="todos-hint" class="wide">
				<b>To-dos.</b> Log: add and finish them. Change: edit them, and move them to the backlog and back.
			</small>
			<small id="suggestions-hint" class="wide">
				<b>Suggestions.</b> Read: see your answers. Log: suggest something for your open time.
			</small>
			<button class="button">Create key</button>
		</form>
	</section>

	{#if data.keys.length}
		<section>
			<h2>Your keys</h2>
			<ul>
				{#each data.keys as { id, name, access, lastUsedDay } (id)}
					<li>
						<h3>{name}</h3>
						<dl>
							{#each allowed(access) as part (part)}
								<div>
									<dt>{parts[part]}</dt>
									<dd>{levels[access[part] ?? 'none']}</dd>
								</div>
							{/each}
						</dl>
						<small>{lastUsedDay ? `Last used ${formatDay(lastUsedDay)}` : 'Never used'}</small>
						<details>
							<summary>Revoke</summary>
							<p>Anything that uses this key stops working at once. It can’t be undone.</p>
							<form method="POST" action="?/revoke" {@attach enhance()}>
								<input type="hidden" name="key" value={id} />
								<button class="button">Revoke {name}</button>
							</form>
						</details>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	p {
		margin: 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	section > :is(p, code, form) {
		margin-top: 12px;
	}

	code {
		display: block;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--field);
		font-size: 16px;
		overflow-wrap: anywhere;
		user-select: all;
	}

	ul {
		margin: 8px 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 16px 0 8px;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	h3 {
		font: 600 18px var(--body);
	}

	dl {
		margin: 6px 0;
	}

	dl div {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
		justify-content: space-between;
		max-width: 420px;
	}

	dd {
		margin: 0;
		font-weight: 600;
	}

	details p {
		margin-bottom: 12px;
	}
</style>
