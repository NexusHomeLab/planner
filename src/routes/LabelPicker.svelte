<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { LabelChoice, LabelKind } from '#lib/mood.ts';
	import LabelTag from './LabelTag.svelte';

	/**
	 * A field with the chosen feelings or tags. It opens a panel to choose from, to search and to change the list. Without
	 * JavaScript, the panel is a plain list of checkboxes under the field.
	 */
	interface Props {
		kind: LabelKind;
		title: string;
		choices: LabelChoice[];
		/** Ids, so a new name changes nothing about what's chosen. */
		chosen: number[];
		/** Saves a change to the person's list, and returns whether that worked. */
		save: (kind: LabelKind, fields: Record<string, string>) => Promise<boolean>;
	}
	let { kind, title, choices, chosen = $bindable(), save }: Props = $props();

	const uid = $props.id();
	let ready = $state(false);
	let open = $state(false);
	let query = $state('');
	let busy = $state(false);
	/** The name that's being changed. */
	let editing = $state<number>();
	let newName = $state('');

	let details: HTMLDetailsElement;
	let summary: HTMLElement;
	let panel: HTMLElement;
	let search = $state<HTMLInputElement>();

	onMount(() => {
		ready = true;
	});

	const clean = (name: string) => name.trim().replace(/\s+/g, ' ');
	const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
	const typed = $derived(clean(query));
	const selected = $derived(choices.filter(({ id }) => chosen.includes(id)));
	const matches = $derived(
		choices.filter(({ name }) => name.toLowerCase().includes(typed.toLowerCase()))
	);
	/** One that was taken off the list, but is on this day, can be added again. */
	const canCreate = $derived(
		typed !== '' && !choices.some(({ name, listed }) => listed && same(name, typed))
	);
	/** What Enter takes in the text field. */
	const first = $derived(
		typed === '' ? undefined : (matches.find(({ name }) => same(name, typed)) ?? matches[0])
	);
	const announcement = $derived.by(() => {
		if (!open || typed === '') return '';
		const count = `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`;
		return `${count}. Enter ${first ? `chooses ${first.name}` : `creates ${typed}`}.`;
	});

	function choose(id: number, on = !chosen.includes(id)) {
		const others = chosen.filter((other) => other !== id);
		chosen = on ? [...others, id] : others;
	}

	async function opened() {
		// `open` may not have changed yet.
		if (!ready || !details.open) return;
		await tick();
		// On a phone, the keyboard would cover the list before anyone has seen it.
		const target = matchMedia('(pointer: coarse)').matches ? panel : search;
		target?.focus({ preventScroll: true });
		panel.scrollIntoView({ block: 'nearest' });
	}

	function close(focus = false) {
		open = false;
		query = '';
		editing = undefined;
		if (focus) void tick().then(() => summary.focus());
	}

	function leave({ relatedTarget }: FocusEvent) {
		// SvelteKit moves the focus to the body after saving. That isn't the person leaving.
		if (!ready || !(relatedTarget instanceof Node) || relatedTarget === document.body) return;
		if (!details.contains(relatedTarget)) close();
	}

	/** Runs one change to the list at a time. */
	async function change(fields: Record<string, string>): Promise<boolean> {
		if (busy) return false;
		busy = true;
		try {
			return await save(kind, fields);
		} finally {
			busy = false;
		}
	}

	async function create() {
		const name = typed;
		if (!(await change({ added: name }))) return;
		await tick();
		const added = choices.find((choice) => choice.listed && same(choice.name, name));
		if (added) choose(added.id, true);
		// Unless something else was typed while it was saved.
		if (typed === name) query = '';
		search?.focus();
	}

	async function rename(id: number, name: string) {
		if (!(await change({ [`label-${id}`]: name }))) return;
		editing = undefined;
		await tick();
		search?.focus();
	}

	function searchKey(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.isComposing) return;
		// Otherwise it would save the mood.
		event.preventDefault();
		if (first) {
			choose(first.id, true);
			query = '';
		} else if (canCreate) void create();
	}

	function panelKey(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			if (editing === undefined) return close(true);
			editing = undefined;
			search?.focus();
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			const stops = [...panel.querySelectorAll<HTMLElement>('[data-stop]')].filter(
				(stop) => stop.offsetParent !== null
			);
			const at = stops.indexOf(document.activeElement as HTMLElement);
			event.preventDefault();
			stops[
				Math.max(0, Math.min(stops.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))
			]?.focus();
		}
	}
</script>

<svelte:document
	onpointerdown={({ target }: PointerEvent) => {
		if (ready && open && !details.contains(target as Node)) close();
	}}
/>

<h4 id="{uid}-title">{title}</h4>
<details bind:this={details} bind:open class={{ ready }} ontoggle={opened} onfocusout={leave}>
	<summary
		bind:this={summary}
		aria-label="{title}: {selected.map(({ name }) => name).join(', ') || 'nothing chosen'}"
		tabindex={ready && open ? -1 : undefined}
	>
		<span class="tags">
			{#each selected as { id, name } (id)}
				<LabelTag {id} {name} />
			{:else}
				<span class="empty">Nothing chosen</span>
			{/each}
		</span>
	</summary>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the keys only help to move around) -->
	<div
		bind:this={panel}
		class="panel"
		role="group"
		aria-labelledby="{uid}-title"
		tabindex="-1"
		onkeydown={panelKey}
	>
		{#if ready}
			<div class="tags top">
				{#each selected as { id, name } (id)}
					<LabelTag {id} {name}>
						<button
							type="button"
							class="remove"
							aria-label="Remove {name}"
							onclick={() => {
								choose(id, false);
								search?.focus();
							}}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
						</button>
					</LabelTag>
				{/each}
				<input
					bind:this={search}
					bind:value={query}
					onkeydown={searchKey}
					data-stop
					class="search"
					maxlength="30"
					autocomplete="off"
					aria-label="Search or create: {title}"
					aria-describedby="{uid}-hint"
				/>
			</div>
			<small id="{uid}-hint">Select an option or create one</small>
			<div role="status" class="hidden">{announcement}</div>
		{/if}
		<ul>
			{#each choices as { id, name, listed } (id)}
				<!-- Hidden and not gone, so what's chosen is still sent. -->
				<li hidden={!matches.some((match) => match.id === id)} class={{ first: first?.id === id }}>
					<label>
						<input
							type="checkbox"
							name={kind}
							value={name}
							checked={chosen.includes(id)}
							onchange={({ currentTarget }) => choose(id, currentTarget.checked)}
							onkeydown={(event) => {
								if (event.key !== 'Enter') return;
								event.preventDefault();
								choose(id);
							}}
							data-stop
						/>
						<LabelTag {id} {name} />
					</label>
					{#if ready && listed}
						<button
							type="button"
							class="more"
							aria-label="Edit {name}"
							aria-expanded={editing === id}
							onclick={() => {
								editing = editing === id ? undefined : id;
								newName = name;
							}}
						>
							…
						</button>
					{/if}
					{#if editing === id}
						<div class="edit">
							<!-- svelte-ignore a11y_autofocus (it was just asked for) -->
							<input
								bind:value={newName}
								autofocus
								maxlength="30"
								aria-label="New name for {name}"
								aria-describedby="{uid}-past"
								onkeydown={(event) => {
									if (event.key !== 'Enter' || event.isComposing) return;
									event.preventDefault();
									if (clean(newName)) void rename(id, newName);
								}}
							/>
							<button
								type="button"
								class="pill"
								disabled={!clean(newName)}
								onclick={() => rename(id, newName)}
							>
								Rename
							</button>
							<button type="button" class="pill" onclick={() => rename(id, '')}>Remove</button>
							<small id="{uid}-past">
								A new name shows on past days too. Removed, it stays on past days.
							</small>
						</div>
					{/if}
				</li>
			{/each}
			{#if ready && canCreate}
				<li class={{ first: !first }}>
					<button type="button" class="create" data-stop onclick={create}>Create “{typed}”</button>
				</li>
			{/if}
		</ul>
	</div>
</details>

<style>
	h4 {
		margin: 0 0 8px;
		font: 600 16px/1.5 var(--body);
	}

	details {
		position: relative;
	}

	summary,
	.panel {
		border: 1px solid var(--edge);
		border-radius: var(--radius);
		background: var(--field);
	}

	summary {
		display: grid;
		align-items: center;
		min-height: 48px;
		padding: 8px 14px;
		font-weight: 400;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
		min-width: 0;
	}

	.empty {
		color: var(--mute);
	}

	.panel {
		position: absolute;
		inset: calc(100% + 4px) 0 auto;
		z-index: 1;
		scroll-margin-bottom: 12px;
		box-shadow: 0 10px 28px rgb(0 0 0 / 0.22);
	}

	/* Over the field itself, so it looks as if the field grows. */
	.ready .panel {
		top: 0;
	}

	/* At the end of the page, room to scroll the whole panel into view. */
	.panel::after {
		position: absolute;
		top: 100%;
		width: 1px;
		height: 12px;
		content: '';
		pointer-events: none;
	}

	/* On a phone, also above a message and the bar. */
	@media (max-width: 820px) {
		.panel::after {
			height: 160px;
		}
	}

	@media (scripting: none) {
		.panel {
			position: static;
			margin-top: 4px;
			box-shadow: none;
		}
	}

	.panel:focus-visible {
		outline: none;
	}

	.top {
		padding: 8px 14px;
		border-bottom: 1px solid var(--line);
	}

	.top:has(.search:focus-visible) {
		border-radius: var(--radius) var(--radius) 0 0;
		outline: 3px solid var(--accent);
	}

	.search {
		flex: 1 1 80px;
		width: auto;
		min-width: 60px;
		min-height: 30px;
		padding: 0;
		border: 0;
		outline: none;
		background: none;
	}

	.panel > small {
		display: block;
		padding: 10px 14px 4px;
	}

	/* As tall as a tag, but its area to tap reaches further. */
	.remove {
		position: relative;
		display: grid;
		width: 24px;
		min-height: 24px;
		margin-right: -6px;
		padding: 0;
		place-items: center;
	}

	.remove::after {
		position: absolute;
		inset: -8px -6px;
		content: '';
	}

	.remove svg {
		width: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	ul {
		max-height: 286px;
		margin: 0;
		padding: 4px 6px 6px;
		overflow-y: auto;
		list-style: none;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		border-radius: 2px;
	}

	li[hidden] {
		display: none;
	}

	li:is(:hover, .first, :has(:focus-visible)) {
		background: var(--soft);
	}

	li label {
		display: flex;
		flex: 1;
		gap: 10px;
		align-items: center;
		min-width: 0;
		min-height: 44px;
		margin: 0;
		padding: 4px 8px;
		font-weight: 400;
		cursor: pointer;
	}

	li input[type='checkbox'] {
		flex: none;
		width: 18px;
		min-height: 18px;
		accent-color: var(--accent);
	}

	.more {
		width: 44px;
		padding: 0;
		font-weight: 700;
	}

	.create {
		flex: 1;
		min-width: 0;
		padding: 4px 8px;
		overflow-wrap: anywhere;
		text-align: left;
	}

	.edit {
		display: flex;
		flex: 1 0 100%;
		flex-wrap: wrap;
		gap: 6px;
		padding: 4px 8px 10px;
	}

	.edit input {
		flex: 1 1 140px;
		width: auto;
		min-width: 0;
		min-height: 44px;
	}

	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
