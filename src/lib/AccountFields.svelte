<script lang="ts">
	import { onMount } from 'svelte';
	import NewPassword from './NewPassword.svelte';

	/** What someone fills in for a new account. */
	interface Props {
		timeZones: string[];
		/** What they sent before, if something was wrong with it. */
		typed?: { username: string; timeZone: string } | null;
	}
	let { timeZones, typed }: Props = $props();

	// Bound, because a plain value would erase what's typed before the page's JavaScript starts.
	let username = $derived(typed?.username ?? '');
	let timeZone = $derived(typed?.timeZone ?? 'UTC');

	onMount(() => {
		const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (!typed && timeZone === 'UTC' && timeZones.includes(own)) timeZone = own;
	});
</script>

<div>
	<label for="username">Username</label>
	<input
		id="username"
		name="username"
		bind:value={username}
		autocomplete="username"
		autocapitalize="none"
		spellcheck="false"
		maxlength="30"
		required
	/>
</div>
<NewPassword />
<div>
	<label for="time-zone">Time zone</label>
	<select id="time-zone" name="timeZone" bind:value={timeZone}>
		{#each timeZones as zone (zone)}
			<option value={zone}>{zone.replaceAll('_', ' ')}</option>
		{/each}
	</select>
</div>

<style>
	select {
		width: 100%;
	}
</style>
