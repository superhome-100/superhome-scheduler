<script lang="ts">
	import { getContext } from 'svelte';
	import CancelForm from './CancelForm.svelte';
	import TrashIcon from './TrashIcon.svelte';
	import type { ReservationEx } from '$types';

	export let rsv: ReservationEx;

	type ModalContext = {
		open: (component: any, props?: Record<string, any>, options?: { closeButton: boolean }) => void;
	};
	const { open } = getContext<ModalContext>('simple-modal');

	const showCancel = (): void => {
		open(
			CancelForm,
			{
				rsv: rsv,
				hasForm: true
			},
			{
				closeButton: false
			}
		);
	};
</script>

<button on:click={showCancel} class="cancel-rsv" aria-label="Cancel reservation">
	<TrashIcon />
</button>
