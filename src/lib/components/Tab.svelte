<script>
	import { getContext } from 'svelte';
	import { TABS } from './Tabs.svelte';

	const tab = {};
	const { registerTab, selectTab, selectedTab } = getContext(TABS);

	registerTab(tab);
</script>

<button
	class="tab-choice" aria-pressed={$selectedTab === tab}
	on:click={() => selectTab(tab)}
>
	<slot />
</button>
