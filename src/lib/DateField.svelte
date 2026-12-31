<script lang="ts">
	import { tick } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { addDays, parseDay, periodAround, weeksOfMonth } from './day.ts';
	import { formatMonths, formatWeekday } from './format.ts';

	/** A date to type or to choose. A phone shows its own calendar, and a computer the one below. */
	interface Props extends HTMLInputAttributes {
		today: string;
		min?: string;
		max?: string;
	}
	let { today, min = '', max = '9999-12-31', ...rest }: Props = $props();

	const id = $props.id();
	let input: HTMLInputElement;
	let button: HTMLButtonElement;
	let calendar: HTMLElement;
	let isOpen = $state(false);
	/** What's in the field. */
	let chosen = $state('');
	/** The day that the arrow keys start from. Its month is shown. */
	let at = $state('');

	const month = $derived(periodAround(at || today, 'month'));
	const before = $derived(addDays(month[0], -1));
	const after = $derived(addDays(month[1], 1));

	const within = (day: string) => (day < min ? min : day > max ? max : day);

	function prepare(event: ToggleEvent) {
		if (event.newState === 'closed') return;
		isOpen = true;
		chosen = input.value;
		at = within(parseDay(chosen) ?? today);
	}

	/** The days go only when it's closed, or the browser can't give the focus back. */
	function toggled(event: ToggleEvent) {
		if (event.newState === 'open') void focus(at);
		else isOpen = false;
	}

	async function focus(day: string) {
		at = within(day);
		await tick();
		calendar.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
	}

	function choose(day: string) {
		input.value = day;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		calendar.hidePopover();
	}

	/** The keys that open the browser's own calendar open this one, where it's used. */
	function openWithKey(event: KeyboardEvent) {
		const opens = event.key === ' ' || (event.key === 'ArrowDown' && event.altKey);
		if (!opens || !button.checkVisibility()) return;
		event.preventDefault();
		calendar.showPopover();
	}

	function move(event: KeyboardEvent, day: string) {
		const weekday = (new Date(day).getUTCDay() + 6) % 7;
		const to = {
			ArrowLeft: addDays(day, -1),
			ArrowRight: addDays(day, 1),
			ArrowUp: addDays(day, -7),
			ArrowDown: addDays(day, 7),
			Home: addDays(day, -weekday),
			End: addDays(day, 6 - weekday),
			PageUp: before,
			PageDown: after
		}[event.key];
		if (!to) return;
		event.preventDefault();
		void focus(to);
	}
</script>

{#snippet arrow(label: string, to: string, path: string)}
	{const isPossible = $derived(within(to) === to)}
	<button
		type="button"
		class="arrow"
		aria-label={label}
		aria-disabled={!isPossible || undefined}
		onclick={() => isPossible && (at = to)}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
	</button>
{/snippet}

{#snippet icon()}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8" />
	</svg>
{/snippet}

<!-- `defaultValue` is what the field goes back to when its form is emptied after saving. -->
<div class="date" style:anchor-name="--{id}">
	<input
		{...rest}
		defaultValue={rest.value}
		bind:this={input}
		type="date"
		min={min || undefined}
		max={max === '9999-12-31' ? undefined : max}
		onkeydown={openWithKey}
	/>
	<span class="hint">{@render icon()}</span>
	<button
		bind:this={button}
		type="button"
		class="open"
		aria-label="Show the calendar"
		popovertarget="{id}-calendar"
	>
		{@render icon()}
	</button>
	<div
		bind:this={calendar}
		id="{id}-calendar"
		class="calendar"
		popover
		role="dialog"
		aria-label="Calendar"
		style:position-anchor="--{id}"
		onbeforetoggle={prepare}
		ontoggle={toggled}
	>
		{#if isOpen}
			<div class="month">
				<h3 aria-live="polite">{formatMonths(...month)}</h3>
				{@render arrow('Previous month', before, 'M15 5l-7 7 7 7')}
				{@render arrow('Next month', after, 'M9 5l7 7-7 7')}
			</div>
			<div class="days">
				{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as name (name)}
					<small aria-hidden="true">{name}</small>
				{/each}
				{#each weeksOfMonth(month[0]) as day (day)}
					{#if day < month[0] || day > month[1]}
						<span></span>
					{:else}
						<button
							type="button"
							class={{ today: day === today }}
							disabled={within(day) !== day}
							tabindex={day === at ? 0 : -1}
							aria-label="{formatWeekday(day)} {day.slice(0, 4)}"
							aria-current={day === today ? 'date' : undefined}
							aria-pressed={day === chosen}
							onclick={() => choose(day)}
							onkeydown={(event) => move(event, day)}
						>
							{Number(day.slice(8))}
						</button>
					{/if}
				{/each}
			</div>
			<div class="foot">
				{#if within(today) === today}
					<button type="button" class="quiet" onclick={() => choose(today)}>Today</button>
				{/if}
				{#if !rest.required}
					<button type="button" class="quiet" onclick={() => choose('')}>No due day</button>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.date {
		position: relative;
	}

	.open,
	.hint {
		display: none;
	}

	svg {
		width: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* A phone and a browser without JavaScript have their own button. */
	@media (pointer: fine) and (scripting: enabled) {
		input {
			padding-right: 44px;
		}

		input::-webkit-calendar-picker-indicator {
			display: none;
		}

		.open {
			position: absolute;
			inset: 0 0 0 auto;
			display: grid;
			width: 44px;
			place-items: center;
			color: var(--mute);
		}

		.open:hover {
			color: inherit;
		}
	}

	/* Only an iPhone or iPad has no button, and an empty field would look like one for text. */
	@media (pointer: coarse) {
		@supports (-webkit-touch-callout: none) {
			.hint {
				position: absolute;
				inset: 0 12px 0 auto;
				display: grid;
				place-items: center;
				color: var(--mute);
				pointer-events: none;
			}
		}
	}

	.calendar {
		width: 340px;
		max-width: calc(100vw - 16px);
		padding: 12px 14px 14px;
		border: 1px solid var(--edge);
		border-radius: var(--radius);
		background: var(--card);
		color: inherit;
		box-shadow: 0 10px 30px #0002;
	}

	/* Elsewhere it's in the middle of the screen. */
	@supports (position-area: bottom) {
		.calendar {
			inset: auto;
			margin: 6px 0;
			position-area: bottom span-right;
			position-try-fallbacks:
				flip-block,
				flip-inline,
				flip-block flip-inline;
		}
	}

	.month {
		display: flex;
		align-items: center;
		margin-bottom: 6px;
	}

	h3 {
		flex: 1;
		font-size: 20px;
	}

	/* Always six weeks high, so the arrows stay in one place. */
	.days {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		grid-template-rows: auto repeat(6, 44px);
		gap: 2px;
		text-align: center;
	}

	small {
		padding: 4px 0;
		font-size: 13px;
	}

	.days button {
		padding: 0;
		border-radius: var(--radius);
	}

	.days button:hover:not(:disabled) {
		background: var(--soft);
	}

	.days button:disabled {
		color: var(--mute);
		opacity: 0.55;
		cursor: default;
	}

	.today {
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}

	.days button[aria-pressed='true'] {
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 600;
	}

	.foot {
		display: flex;
		justify-content: space-between;
		margin-top: 8px;
	}
</style>
