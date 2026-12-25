<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { addDays } from '#lib/day.ts';
	import { formatWeekday } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const isToday = $derived(data.day === data.today);
</script>

<svelte:head>
	<title>{isToday ? 'Today' : formatWeekday(data.day)} · Our days</title>
</svelte:head>

<!-- A phone keeps pages open for days, so look again at what day it is. -->
<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'visible') void invalidateAll();
	}}
/>

<div class="sky">
	<div>
		<h1>{formatWeekday(data.day)}</h1>
		{#if isToday}
			<a href={resolve(`/?day=${addDays(data.today, -1)}`)}>Open yesterday</a>
		{:else}
			<a href={resolve('/')}>Back to today</a>
		{/if}
	</div>
</div>

<main class="page">
	<p class="card">
		Logging comes next. For now you can set up your
		<a href={resolve('/trackers')}>trackers</a>.
	</p>
</main>

<style>
	.sky {
		padding: 30px 20px;
		background: linear-gradient(var(--sky-top), var(--sky-middle) 55%, var(--sky-bottom));
	}

	.sky > div {
		max-width: 1120px;
		margin: auto;
	}

	h1 {
		font-size: clamp(28px, 5vw, 52px);
	}

	.sky a {
		display: inline-block;
		padding: 10px 0;
		color: inherit;
		font-weight: 600;
	}
</style>
