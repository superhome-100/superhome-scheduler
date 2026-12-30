<script lang="ts">
	import '../style.css';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { dayjs } from '$lib/datetimeUtils';
	import type { Tables } from '$lib/supabase.types';
	type Buoy = Tables<'Buoys'>;
	import type { PageData } from './$types';
	import { equipment, protectedBuoy } from './buoys';
	import toast from 'svelte-french-toast';

	export let data: PageData;
	const blank: Buoy = {
		id: '',
		name: '',
		maxDepth: null,
		isActive: true,
		pulley: false,
		extraBottomWeight: false,
		bottomPlate: false,
		largeBuoy: false,
		createdAt: '',
		updatedAt: ''
	};
	let draft: Buoy | null = null;
	let busy = false;
	let message = '';
	let confirmCount = 0;
	let status = 'true';
	// Keep the editor and empty state aligned with the visible table columns.
	let compact = false;
	$: columnCount = compact ? 3 : 3 + equipment.length;
	onMount(() => {
		const mobile = window.matchMedia('(max-width: 760px)');
		const sync = () => (compact = mobile.matches);
		sync();
		mobile.addEventListener('change', sync);
		return () => mobile.removeEventListener('change', sync);
	});
	const emptyFilters = { pulley: '', extraBottomWeight: '', bottomPlate: '', largeBuoy: '' };
	let filters = { ...emptyFilters };
	let order = 'asc';
	let showFilters = false;
	$: active = data.buoys.filter((b) => b.isActive).length;
	$: filterCount = Object.values(filters).filter(Boolean).length;
	$: rows = data.buoys
		.filter(
			(b) =>
				(!status || String(b.isActive) === status) &&
				equipment.every(([key]) => !filters[key] || filters[key] === String(b[key]))
		)
		.sort((a, b) => {
			if (order !== 'name') {
				if (a.maxDepth === null || b.maxDepth === null)
					return Number(a.maxDepth === null) - Number(b.maxDepth === null);
				if (a.maxDepth !== b.maxDepth)
					return (a.maxDepth - b.maxDepth) * (order === 'asc' ? 1 : -1);
			}
			return a.name.localeCompare(b.name, 'en', { numeric: true });
		});
	$: displayed = draft?.id === '' ? [blank, ...rows] : rows;
	function resetFeedback() {
		message = '';
		confirmCount = 0;
	}
	function edit(b: Buoy | null) {
		resetFeedback();
		draft = b ? { ...b } : null;
	}
	const save: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ result, update }) => {
			try {
				if (result.type === 'success') {
					const name = draft?.name.trim();
					await update({ reset: false });
					edit(null);
					toast.success('Saved buoy ' + name);
				} else if (result.type === 'failure') {
					message = String(result.data?.message ?? 'Could not save changes.');
					confirmCount = Number(result.data?.count ?? 0);
				} else {
					message = 'Could not verify the save. Refresh before retrying.';
				}
			} finally {
				busy = false;
			}
		};
	};
</script>

<svelte:head><title>SuperHOME Scheduler</title></svelte:head>
<div class="admin-view">
	<header>
		<div>
			<h1>Buoys</h1>
			<p>{data.buoys.length} total · {active} active · {data.buoys.length - active} inactive</p>
		</div>
		<button class="btn-save" disabled={!!draft} on:click={() => edit(blank)}>+ Add Buoy</button>
	</header>
	<fieldset disabled={!!draft}>
		<div class="tools">
			<select aria-label="Status" bind:value={status}>
				<option value="">All statuses</option><option value="true">Active</option><option
					value="false">Inactive</option
				>
			</select>
			<select aria-label="Sort by" bind:value={order}>
				<option value="name">Name A–Z</option><option value="asc">Shallow first</option><option
					value="desc">Deep first</option
				>
			</select>
			<button
				class="filter"
				aria-expanded={showFilters}
				on:click={() => (showFilters = !showFilters)}
				>Equipment {filterCount ? '(' + filterCount + ')' : ''} {showFilters ? '▴' : '▾'}</button
			>
		</div>
		{#if showFilters}
			<div class="field-grid options">
				{#each equipment as [key, label]}
					<label
						>{label}<select bind:value={filters[key]}>
							<option value="">Any</option><option value="true">Yes</option><option value="false"
								>No</option
							>
						</select></label
					>
				{/each}
			</div>
		{/if}
		{#if status || filterCount}
			<p>
				{rows.length} matching ·
				<button
					class="clear"
					on:click={() => {
						status = '';
						filters = { ...emptyFilters };
					}}>Clear filters</button
				>
			</p>
		{/if}
	</fieldset>
	<table class="content-table">
		<thead
			><tr>
				<th>Buoy</th><th>Max Depth</th>
				{#if !compact}{#each equipment as item}<th class="gear">{item[1]}</th>{/each}{/if}
				<th>Status</th>
			</tr></thead
		>
		<tbody>
			{#each displayed as b (b.id)}
				{#if b.id}
					<tr
						class="main-row"
						class:expanded={draft?.id === b.id}
						class:inactive={!b.isActive}
						on:click={() => {
							if (!draft) edit(b);
						}}
					>
						<td
							><button class="name" disabled={!!draft} aria-expanded={draft?.id === b.id}
								>{b.name}</button
							>
							{#if protectedBuoy(b)}<small>Read only</small>{/if}
						</td>
						<td>{b.maxDepth === null ? '—' : b.maxDepth + ' m'}</td>
						{#if !compact}{#each equipment as [key, label]}
								<td class="gear" class:equipped={b[key]} title={label}
									>{b[key] === null ? 'N/A' : b[key] ? '✓' : '—'}</td
								>
							{/each}{/if}
						<td><span class:active={b.isActive}>● {b.isActive ? 'Active' : 'Inactive'}</span></td>
					</tr>
				{/if}
				{#if draft && draft.id === b.id}
					<tr class="details-row"
						><td colspan={columnCount}>
							<form class="editor-panel" method="POST" use:enhance={save} on:input={resetFeedback}>
								<input type="hidden" name="id" value={draft.id} />
								<input type="hidden" name="updatedAt" value={draft.updatedAt} />
								<input type="hidden" name="confirmCount" value={confirmCount} />
								{#if b.id && protectedBuoy(b)}
									<p>Special or incomplete record · Read only</p>
									{#each equipment as [key, label]}<p>
											{label} · {b[key] === null ? 'N/A' : b[key] ? 'Yes' : 'No'}
										</p>{/each}
								{:else}
									<fieldset disabled={busy}>
										<div class="field-grid">
											<label
												>Buoy Name<input
													name="name"
													required
													maxlength="40"
													readonly={!!b.id}
													bind:value={draft.name}
												/></label
											>
											<label
												>Max Depth (m)<input
													name="maxDepth"
													type="number"
													required
													min="0"
													step="1"
													bind:value={draft.maxDepth}
												/></label
											>
										</div>
										<div class="field-grid options">
											{#each equipment as [key, label]}
												<label class="check"
													><input type="checkbox" bind:checked={draft[key]} />{label}</label
												>
												<input type="hidden" name={key} value={String(draft[key])} />
											{/each}
										</div>
										<label class="check"
											><input
												type="checkbox"
												role="switch"
												bind:checked={draft.isActive}
											/>Active</label
										>
										<input type="hidden" name="isActive" value={String(draft.isActive)} />
										{#if !draft.isActive}<p>
												Excluded from automatic assignment. Existing assignments stay in place.
											</p>{/if}
									</fieldset>
								{/if}
								{#if b.id}<p>
										Created {dayjs(b.createdAt).tz('Asia/Manila').format('YYYY-MM-DD')} · Updated {dayjs(
											b.updatedAt
										)
											.tz('Asia/Manila')
											.format('YYYY-MM-DD HH:mm')} PHT
									</p>{/if}
								{#if message}<p role="alert">{message}</p>{/if}
								<div class="control-strip">
									{#if !b.id || !protectedBuoy(b)}
										<button class="btn-save" type="submit" disabled={busy}
											>{busy
												? 'Saving…'
												: confirmCount
												? 'Confirm Deactivation'
												: b.id
												? 'Apply Changes'
												: 'Add Buoy'}</button
										>
									{/if}
									<button
										class="btn-cancel"
										type="button"
										disabled={busy}
										on:click={() => edit(null)}
										>{b.id && protectedBuoy(b) ? 'Close' : 'Cancel'}</button
									>
								</div>
							</form>
						</td></tr
					>
				{/if}
			{:else}
				<tr><td colspan={columnCount}>No matching buoys.</td></tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	header,
	.tools {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex-wrap: wrap;
		margin-bottom: 1rem;
	}
	header {
		justify-content: space-between;
	}
	h1 {
		font-size: 1.4rem;
		font-weight: 600;
	}
	p,
	small {
		display: block;
		color: var(--text-label);
		font-size: 0.85rem;
		margin: 0.4rem 0;
	}
	.tools > * {
		margin: 0;
		min-height: 42px;
		flex: 0 1 180px;
		min-width: 0;
	}
	.filter {
		border: 1px solid var(--border-default);
		border-radius: 9px;
		background: var(--mist-card);
		color: var(--mist-link);
	}
	.clear,
	.name {
		font-weight: 600;
		color: var(--accent-blue);
	}
	.options {
		margin: 1rem 0;
	}
	.check {
		flex-direction: row;
		align-items: center;
		gap: 0.6rem;
		text-transform: none;
		font-size: 0.95rem;
		color: var(--text-primary);
		font-weight: 400;
	}
	.check input {
		margin: 0;
		accent-color: var(--accent-blue);
		width: 1.15rem;
		height: 1.15rem;
		appearance: auto;
	}
	.check input[role='switch'] {
		appearance: none;
		background: var(--border-default);
		width: 2.3rem;
		border: none;
		border-radius: 1rem;
		padding: 2px;
		cursor: pointer;
	}
	.check input[role='switch']:checked {
		background: var(--accent-green);
	}
	.check input[role='switch']::before {
		display: block;
		content: '';
		background: white;
		width: 0.9rem;
		height: 0.9rem;
		border-radius: 50%;
	}
	.check input[role='switch']:checked::before {
		margin-left: auto;
	}
	th,
	td {
		overflow-wrap: anywhere;
		font-size: 0.9rem;
		padding: 0.65rem 0.4rem;
	}
	th {
		color: var(--text-label);
		font-size: 0.8rem;
	}
	.gear {
		text-align: center;
	}
	.equipped {
		color: var(--mist-link);
		font-weight: 700;
	}
	.name {
		background: var(--mist-soft);
		min-width: 36px;
		max-width: 100%;
		padding: 5px 8px;
	}
	.clear {
		background: transparent;
		padding: 4px;
	}
	.tools {
		margin-bottom: 4px;
	}
	.inactive,
	.inactive .name {
		color: var(--text-label);
	}
	.active {
		color: var(--accent-green);
	}
	.main-row:hover {
		background: var(--bg-expanded);
	}
	[role='alert'] {
		font-weight: 600;
		color: var(--accent-red);
	}
	button:disabled {
		cursor: default;
	}
	header button:disabled,
	fieldset:disabled,
	.control-strip button:disabled {
		opacity: 0.6;
	}
	.control-strip {
		flex-wrap: wrap;
	}
	@media (max-width: 760px) {
		.tools {
			gap: 6px;
			display: grid;
			grid-template-columns: 0.85fr 1.22fr 1fr;
		}
		.tools > * {
			font-size: 14px;
			padding-left: 6px;
		}
		.tools .filter {
			padding: 0 3px;
		}
		.main-row td:last-child {
			white-space: nowrap;
		}
		th:first-child {
			width: 38%;
		}
		.name {
			font-size: 13px;
			padding: 5px 4px;
			max-width: 100%;
			overflow-wrap: anywhere;
		}
		.editor-panel {
			padding: 0.8rem;
			margin: 0.2rem;
		}
		.field-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
