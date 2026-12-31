<script lang="ts">
	import { page } from '$app/state';
</script>

<!-- For a form that adds something. When it's sent twice, `onceFrom` recognises it by this id and by
	what it says, so two forms on a page must differ in a field, such as `tracker`. -->
<input type="hidden" name="requestId" value={page.data.requestId} />
