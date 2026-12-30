<script lang="ts">
	/** The area of life a goal belongs to, with the ones the person has used before. */
	let { areas, value = '' }: { areas: string[]; value?: string } = $props();
</script>

<div>
	<label for="area">Area (optional)</label>
	<input id="area" name="area" maxlength="30" placeholder="Money" list="areas" {value} />
	<datalist id="areas">
		{#each areas as area (area)}<option value={area}></option>{/each}
	</datalist>
</div>
