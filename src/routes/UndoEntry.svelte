<script lang="ts">
	import { enhance } from '$app/forms';
	import type { EntryChange } from '#lib/server/db/entry.ts';

	/** Puts back the total that was just replaced. */
	let { change, keepDay = '' }: { change: EntryChange; keepDay?: string } = $props();
</script>

<form method="POST" action="?/undo{keepDay}" {@attach enhance()}>
	<input type="hidden" name="day" value={change.day} />
	<input type="hidden" name="tracker" value={change.trackerId} />
	<input type="hidden" name="before" value={change.before ?? ''} />
	<input type="hidden" name="after" value={change.after ?? ''} />
	<input type="hidden" name="corrected" value={change.corrected} />
	<button class="quiet">Undo</button>
</form>
