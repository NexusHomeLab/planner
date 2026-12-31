<script lang="ts">
	import DateField from '#lib/DateField.svelte';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.todo.name} · Pillar</title>
</svelte:head>

<main class="page narrow">
	<h1>To-do</h1>
	{#if form?.message}
		<p class="notice" role="alert">{form.message}</p>
	{/if}
	<form method="POST" action="?/save" class="fields" {@attach enhance()}>
		<div class="wide">
			<label for="name">Name</label>
			<input id="name" name="name" maxlength="100" value={data.todo.name} required />
		</div>
		<div>
			<label for="dueDay">By (optional)</label>
			<DateField today={data.today} id="dueDay" name="dueDay" value={data.todo.dueDay} />
		</div>
		<div>
			<label for="minutes">Minutes it takes (optional)</label>
			<input
				id="minutes"
				name="minutes"
				type="number"
				inputmode="numeric"
				min="1"
				max="1440"
				value={data.todo.minutes}
			/>
		</div>
		<button class="button">Save</button>
	</form>
	<form method="POST" action="?/delete" {@attach enhance()}>
		<button class="quiet">Delete this to-do</button>
	</form>
</main>
