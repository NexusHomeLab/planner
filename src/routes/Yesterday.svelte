<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAmount } from '#lib/format.ts';
	import { keepFocus } from '#lib/keep-focus.ts';
	import { moods } from '#lib/mood.ts';
	import type { LayoutData as PageData } from './(today)/$types';

	/** What wasn't logged yesterday, and only that. */
	let { yesterday }: { yesterday: NonNullable<PageData['yesterday']> } = $props();

	let title = $state<HTMLElement>();
	const count = $derived(yesterday.trackers.length + Number(yesterday.isMoodMissing));

	/** What was saved is gone from here, so go to the title, or to the numbers above when nothing is missing now. */
	const save = keepFocus({
		reset: false,
		otherwise: () => title ?? document.getElementById('numbers')
	});

	type Missing = NonNullable<PageData['yesterday']>['trackers'][number];

	function detail({ rule, target, unit, period, daysDone }: Missing): string {
		if (rule === 'at_least' && period === 'week') return `${daysDone} of ${target} days last week`;
		const amount = formatAmount(target, unit);
		if (rule === 'at_least') return target === 1 && !unit ? 'Every day' : `At least ${amount}`;
		return `Under ${amount} a ${period}`;
	}
</script>

{#if count}
	<section aria-labelledby="yesterday">
		<h2 id="yesterday" tabindex="-1" bind:this={title}>
			{count === 1 ? 'One thing' : `${count} things`} missing from yesterday
		</h2>
		<p>Leave it empty if you don’t know.</p>
		{#each yesterday.trackers as tracker (tracker.id)}
			{const { id, name, unit, hasAmount } = $derived(tracker)}
			<form method="POST" action="?/set" class="row" {@attach enhance(save)}>
				<input type="hidden" name="day" value={yesterday.day} />
				<input type="hidden" name="tracker" value={id} />
				<div>
					<b>{name}</b>
					<small>{detail(tracker)}</small>
				</div>
				{#if hasAmount}
					<label class="field">
						{#if unit === '$'}<span aria-hidden="true">$</span>{/if}
						<input
							name="amount"
							type="number"
							inputmode="decimal"
							min="0"
							step="any"
							aria-label="Yesterday: {name}"
							required
						/>
						{#if unit && unit !== '$'}<span aria-hidden="true">{unit}</span>{/if}
					</label>
					<button class="pill" aria-label="Save yesterday: {name}">Save</button>
				{:else}
					<button class="pill" name="amount" value="1" aria-label="Done yesterday: {name}">
						Done
					</button>
					<button class="pill" name="amount" value="0" aria-label="Not done yesterday: {name}">
						Not done
					</button>
				{/if}
			</form>
		{/each}
		{#if yesterday.isMoodMissing}
			<form method="POST" action="?/setScore" class="mood" {@attach enhance(save)}>
				<input type="hidden" name="day" value={yesterday.day} />
				<b id="yesterday-mood">How was yesterday?</b>
				<small>1 is worst, 10 is best</small>
				<div class="scale" role="group" aria-labelledby="yesterday-mood">
					{#each moods as name, i (name)}
						<button
							name="mood"
							value={i + 1}
							aria-label={name}
							style:background="var(--score-{i + 1})"
							style:color="var(--on-score-{i + 1})"
						>
							{i + 1}
						</button>
					{/each}
				</div>
			</form>
		{/if}
	</section>
{/if}

<style>
	section {
		max-width: 600px;
		margin-top: 32px;
	}

	h2 {
		scroll-margin-top: 20px;
	}

	p {
		margin: 8px 0;
		color: var(--mute);
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 150px 92px;
		gap: 8px;
		align-items: center;
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	b {
		font-size: 17px;
		font-weight: 600;
	}

	small {
		display: block;
	}

	.pill {
		padding: 0;
	}

	.mood {
		padding: 14px 0;
	}

	.scale {
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 1fr));
		gap: 2px;
		margin-top: 10px;
	}

	.scale button {
		min-height: 48px;
		border: 0;
		font-weight: 650;
	}

	@media (max-width: 520px) {
		.row {
			grid-template-columns: minmax(0, 1fr) 92px;
		}

		.row > div {
			grid-column: 1 / -1;
		}

		.scale {
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: 6px;
		}
	}
</style>
