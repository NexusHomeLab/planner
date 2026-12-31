<script lang="ts">
	/** The two fields for a new password. */
	let { label = 'Password' }: { label?: string } = $props();
</script>

<div>
	<label for="password">{label}</label>
	<input
		id="password"
		name="password"
		type="password"
		autocomplete="new-password"
		minlength="10"
		maxlength="1000"
		aria-describedby="long"
		required
	/>
	<small id="long">At least 10 characters.</small>
</div>
<div>
	<label for="again">{label} again</label>
	<input
		id="again"
		name="again"
		type="password"
		autocomplete="new-password"
		maxlength="1000"
		required
	/>
</div>
