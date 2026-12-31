<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountFields from '#lib/AccountFields.svelte';
	import Entrance from '#lib/Entrance.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Create your account · Pillar</title>
</svelte:head>

{#if data.username}
	<main class="page narrow">
		<h1>This is an invitation</h1>
		<p>
			You’re logged in as <b>{data.username}</b>, so there’s nothing to do here. The link is for
			someone who has no account yet. They open it on their own device.
		</p>
	</main>
{:else}
	<Entrance>
		{#if data.works}
			<form method="POST">
				<h2>Create your account</h2>
				<p>Someone invited you to Pillar. Only you see what you put in it.</p>
				{#if form?.message}
					<p class="notice" role="alert">{form.message}</p>
				{/if}
				<AccountFields timeZones={data.timeZones} typed={form} />
				<button class="button">Create account</button>
			</form>
		{:else}
			<h2>This invitation doesn’t work</h2>
			<p>
				It was used already, it’s too old, or it was cancelled. Ask the person who sent it for a new
				one.
			</p>
			<a href={resolve('/login')}>Log in to an account you have</a>
		{/if}
	</Entrance>
{/if}

<style>
	a {
		justify-self: start;
		min-height: 44px;
		align-content: center;
		color: inherit;
	}
</style>
