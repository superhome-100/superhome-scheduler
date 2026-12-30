<script lang="ts">
	import { page } from '$app/stores';
	import { replaceState } from '$app/navigation';
	import ReservationsPage from '$lib/components/ReservationsPage.svelte';

	function setPeriod(index: number) {
		const url = new URL($page.url);
		if (index === 1) url.searchParams.set('tab', 'completed');
		else url.searchParams.delete('tab');
		replaceState(url, $page.state);
	}
</script>

<ReservationsPage
	tabIndex={$page.url.searchParams.get('tab') === 'completed' ? 1 : 0}
	on:change={(event) => setPeriod(event.detail)}
/>
