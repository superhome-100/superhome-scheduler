<script lang="ts">
	import { getCategoryDatePath } from '$lib/url';
	import type { Enums } from '$lib/supabase.types';

	export let category: Enums<'reservation_category'>;
	export let month: string | undefined = undefined;
	export let dayStr: string | undefined = undefined;

	const choices = [
		{ key: 'openwater', label: 'Open Water' },
		{ key: 'pool', label: 'Pool' },
		{ key: 'classroom', label: 'Classroom' }
	] as const;
</script>

<nav aria-label="Calendar category" data-category={category}>
	{#each choices as { key, label }}
		<a
			href={month ? `/multi-day/${key}/${month}` : getCategoryDatePath(key, dayStr)}
			aria-current={category === key ? 'page' : undefined}
		>{label}</a>
	{/each}
</nav>

<style>
	nav {
		--track: #e8edf2;
		--side: 39%;
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: var(--side) 1fr var(--side);
		flex-basis: 336px;
		min-height: 42px;
		border: 3px solid var(--track);
		border-radius: 11px;
		background: var(--track);
	}
	nav::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 auto 0 0;
		width: var(--side);
		border-radius: 8px;
		background: var(--mist-primary);
		box-shadow: var(--mist-shadow);
	}
	nav[data-category='pool']::before {
		left: var(--side);
		width: calc(100% - 2 * var(--side));
	}
	nav[data-category='classroom']::before {
		left: calc(100% - var(--side));
	}
	a {
		position: relative;
		display: grid;
		place-items: center;
		color: var(--mist-ink);
		text-decoration: none;
		white-space: nowrap;
		font-size: clamp(13px, 3.8vw, 15px);
		font-weight: 600;
		letter-spacing: -0.025em;
		border-radius: 8px;
		touch-action: manipulation;
	}
	a[aria-current] {
		color: white;
	}
	a:not([aria-current]) + a:not([aria-current])::before {
		content: '';
		position: absolute;
		left: 0;
		height: 50%;
		border-left: 1px solid var(--mist-border);
	}
	@media (hover: hover) {
		a:not([aria-current]):hover {
			background: var(--mist-card);
		}
	}
	@media (prefers-color-scheme: dark) {
		nav {
			--track: var(--mist-soft);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		nav::before {
			transition: left 160ms ease, width 160ms ease;
		}
	}
</style>
