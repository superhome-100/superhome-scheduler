<script lang="ts">
	import { getContext } from 'svelte';
	import ReservationForm from './ReservationForm.svelte';
	import ReservationButton from './ReservationButton.svelte';

	export let category: 'openwater' | 'classroom' | 'pool' = 'openwater';
	export let dayStr: string | undefined = undefined;

	/* require date to be a fn to enable lazy evaluation since it 
    might depend on values from the database, which may not have
    loaded by the time the page renders, e.g. immediately after 
    a refresh */

	type ModalContext = {
		open: (component: any, props?: Record<string, any>) => void;
	};
	const { open } = getContext<ModalContext>('simple-modal');

	export const showDialog = (): void => {
		open(ReservationForm, {
			category,
			dayStrIn: dayStr,
			hasForm: true
		});
	};
</script>

<button type="button" class="new-booking" aria-label="New Reservation" on:click={showDialog}>
	<ReservationButton /><span>New Reservation</span>
</button>
