<script lang="ts">
	import { Constants } from '$lib/supabase.types';

	// State management for RequestBody
	let payload = {
		title: '',
		body: '',
		happeningInTheNextHours: '24',
		category: '',
		owTime: ''
	};

	let loading = false;
	let result: { status: 'success'; data: object } | { status: 'error'; error?: string } | null =
		null;

	async function sendPostRequest() {
		loading = true;
		result = null;

		try {
			const response = await fetch('/admin/notify-reservations', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...payload,
					// Ensure optional fields are sent as undefined if empty
					category: payload.category || undefined,
					owTime: payload.owTime || undefined
				})
			});
			result = await response.json();
		} catch (e) {
			result = { status: 'error', error: String(e) };
		} finally {
			loading = false;
		}
	}
</script>

<section class="notice-panel">
	<h1>Send Notification</h1>
	<p>Send a push notification to everyone with a reservation matching these filters.</p>
	<form on:submit|preventDefault={sendPostRequest}>
		<label>Title<input type="text" bind:value={payload.title} required /></label>
		<label>Message<textarea rows="4" bind:value={payload.body} required /></label>
		<div class="recipients">
			<label
				>Next (hours)<input
					type="number"
					bind:value={payload.happeningInTheNextHours}
					required
				/></label
			>
			<label
				>Category<select bind:value={payload.category}
					><option value="">All categories</option>
					{#each Constants['public']['Enums']['reservation_category'] as v}<option value={v}
							>{v}</option
						>{/each}
				</select></label
			>
			<label
				>Open Water session<select bind:value={payload.owTime}
					><option value="">All sessions</option>
					{#each Constants['public']['Enums']['reservation_ow_time'] as v}<option value={v}
							>{v}</option
						>{/each}
				</select></label
			>
		</div>
		<button type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send Notification'}</button>
		{#if result}
			<div role="status">
				{result.status}
				{JSON.stringify(result.status === 'success' ? result.data : result.error)}
			</div>
		{/if}
	</form>
</section>

<style>
	section {
		max-width: 760px;
	}
	p {
		color: var(--mist-sub);
		margin: 8px 0 22px;
	}
	form {
		background: var(--mist-card);
		padding: clamp(14px, 3vw, 28px);
		border: 1px solid var(--mist-line);
		border-radius: 16px;
		box-shadow: var(--mist-shadow);
		display: grid;
		gap: 20px;
		overflow-wrap: anywhere;
	}
	label {
		font-size: 14px;
		font-weight: 550;
		display: grid;
		gap: 6px;
		min-width: 0;
	}
	label > * {
		font-weight: 400;
		width: 100%;
	}
	.recipients {
		display: grid;
		gap: 10px;
		grid-template-columns: repeat(auto-fit, minmax(min(158px, 100%), 1fr));
	}
	button {
		justify-self: end;
	}
</style>
