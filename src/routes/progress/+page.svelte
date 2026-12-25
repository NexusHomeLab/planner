<script lang="ts">
	import { resolve } from '$app/paths';
	import ProgressBar from '#lib/ProgressBar.svelte';
	import Change from './Change.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const percent = (share: number) => `${Math.round(share * 100)}%`;
	const points = (share: number) => `${Math.round(share * 100)} pts`;
	const oneDecimal = (value: number) => value.toFixed(1);

	const summary = $derived([
		{ name: 'Habits done', ...data.summary.habits, full: 1, text: percent, size: points },
		{ name: 'Weeks in budget', ...data.summary.budgets, full: 1, text: percent, size: points },
		{ name: 'Average mood', ...data.summary.mood, full: 5, text: oneDecimal, size: oneDecimal },
		{ name: 'Days checked in', ...data.summary.checkedIn, full: 1, text: percent, size: points }
	]);
</script>

<svelte:head>
	<title>Progress · Our days</title>
</svelte:head>

<main class="page">
	<h1>Progress</h1>
	<div class="range">
		<small>
			Full weeks only, up to last Sunday. Arrows compare with the {data.count} weeks before.
		</small>
		<div class="segments" role="group" aria-label="Range">
			{#each [4, 12] as count (count)}
				<a
					href={resolve(`/progress?weeks=${count}`)}
					aria-current={data.count === count ? 'true' : undefined}
					data-sveltekit-noscroll
				>
					Last {count} weeks
				</a>
			{/each}
		</div>
	</div>

	<div class="summary">
		{#each summary as { name, value, change, full, text, size } (name)}
			<section class="card">
				<h2>{name}</h2>
				{#if value === null}
					<p>Not enough yet</p>
				{:else}
					<p>
						<strong>{text(value)}</strong>
						<Change {change} text={size} />
					</p>
					<ProgressBar value={value / full} />
				{/if}
			</section>
		{/each}
	</div>
</main>

<style>
	.range {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 22px;
		align-items: center;
		justify-content: space-between;
	}

	.summary {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 20px;
	}

	.summary .card {
		padding: 18px 20px;
	}

	.summary h2 {
		font: 600 16px/1.3 var(--body);
		overflow-wrap: anywhere;
	}

	p {
		display: flex;
		flex-wrap: wrap;
		gap: 0 8px;
		align-items: baseline;
		justify-content: space-between;
		margin: 4px 0 0;
	}

	strong {
		font: 400 32px/1.2 var(--head);
	}

	@media (max-width: 820px) {
		.summary {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 12px;
		}

		.summary .card {
			padding: 14px 16px;
		}

		strong {
			font-size: 28px;
		}
	}
</style>
