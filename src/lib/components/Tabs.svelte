<script context="module" lang="ts">
	export const TABS = {};
</script>

<script lang="ts">
	export let tabIndex = 0;
	export let disableNav = false;
	import { swipe } from 'svelte-gestures';
	import { createEventDispatcher, setContext, onDestroy } from 'svelte';
	import { writable } from 'svelte/store';

	const dispatch = createEventDispatcher<{ change: number }>();
	const tabs: object[] = [];
	const panels: object[] = [];
	const selectedTab = writable<object | undefined>();
	const selectedPanel = writable<object | undefined>();

	setContext(TABS, {
		registerTab: (tab: object) => {
			tabs.push(tab);
			if (tabs.length - 1 === tabIndex) selectedTab.set(tab);

			onDestroy(() => {
				const i = tabs.indexOf(tab);
				tabs.splice(i, 1);
				selectedTab.update((current) =>
					current === tab ? tabs[i] || tabs[tabs.length - 1] : current
				);
			});
		},

		registerPanel: (panel: object) => {
			panels.push(panel);
			if (panels.length - 1 === tabIndex) selectedPanel.set(panel);

			onDestroy(() => {
				const i = panels.indexOf(panel);
				panels.splice(i, 1);
				selectedPanel.update((current) =>
					current === panel ? panels[i] || panels[panels.length - 1] : current
				);
			});
		},

		selectTab: (tab: object) => selectIndex(tabs.indexOf(tab)),

		selectedTab,
		selectedPanel
	});

	$: {
		$selectedTab = tabs[tabIndex];
		$selectedPanel = panels[tabIndex];
	}

	function selectIndex(index: number) {
		if (disableNav || !tabs[index] || tabIndex === index) return;
		tabIndex = index;
		dispatch('change', index);
	}

	function nextTab() {
		selectIndex((tabIndex + 1) % tabs.length);
	}

	function prevTab() {
		selectIndex((tabs.length + tabIndex - 1) % tabs.length);
	}

	function handleKeypress(e: KeyboardEvent) {
		if (!(e.target instanceof HTMLElement)) return;
		const { tagName } = e.target;
		const isEditable = e.target.isContentEditable;
		// Filter out inputs, textareas, and contenteditable elements
		if (tagName === 'INPUT' || tagName === 'TEXTAREA' || isEditable) {
			return;
		}
		if (!disableNav) {
			if (e.keyCode == 37) {
				prevTab();
			} else if (e.keyCode == 39) {
				nextTab();
			}
		}
	}

	function handleSwipe(event: CustomEvent<{ direction: string }>) {
		if (!disableNav) {
			if (event.detail.direction === 'left') {
				nextTab();
			} else if (event.detail.direction === 'right') {
				prevTab();
			}
		}
	}
</script>

<svelte:window on:keydown={handleKeypress} />

<div
	class="text-center min-h-[500px]"
	use:swipe={{ timeframe: 300, minSwipeDistance: 10, touchAction: 'pan-y' }}
	on:swipe={handleSwipe}
>
	<slot />
</div>
