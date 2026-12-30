<script lang="ts">
	import { storedUser as user } from '$lib/client/stores';
	import { goto } from '$app/navigation';

	$: {
		if ($user) {
			goto('/');
		}
	}
</script>
<div class="entry-panel">
<h1>Connection error</h1>
<p>We’re having trouble reaching the server. Please try again later.</p>
<a href="/" class="mist-primary">Home</a>
</div>
