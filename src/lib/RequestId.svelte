<script lang="ts">
	import { page } from '$app/state';
</script>

<!-- For a form that adds something. When it's sent twice, `onceFrom` recognises it by this id. -->
<input type="hidden" name="requestId" value={page.data.requestId} />
