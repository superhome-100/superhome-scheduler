<script lang="ts">
	import Modal from '$lib/components/Modal.svelte';
	import ReservationDialog from '$lib/components/ReservationDialog.svelte';
	import { Tabs, TabList, TabPanel, Tab } from '$lib/tabs';
	import { storedUser as user } from '$lib/client/stores';
	import MyReservationsUpcoming from '$lib/components/MyReservationsUpcoming.svelte';
	import MyReservationsPassed from '$lib/components/MyReservationsPassed.svelte';

	export let tabIndex = 0;

	let modalOpened = false;
	const onOpen = () => (modalOpened = true);
	const onClose = () => (modalOpened = false);
</script>

{#if $user != null}
	{#if $user.status === 'disabled'}
		<p class="mb-4">Account not activated. <a class="underline" href="/">Contact SuperHOME</a></p>
	{/if}
	<div class="page-heading">
		<h1>My Reservations</h1>
		<div class="flex-shrink-0">
			{#if $user.status !== 'disabled'}
				<Modal><ReservationDialog /></Modal>
			{/if}
		</div>
	</div>
	<Tabs {tabIndex} disableNav={modalOpened} on:change>
		<TabList>
			<Tab>Upcoming</Tab>
			<Tab>Completed</Tab>
		</TabList>

		<TabPanel>
			<Modal on:open={onOpen} on:close={onClose}>
				<MyReservationsUpcoming />
			</Modal>
		</TabPanel>
		<TabPanel>
			<Modal on:open={onOpen} on:close={onClose}>
				<MyReservationsPassed />
			</Modal>
		</TabPanel>
	</Tabs>
{:else}
	<br />
	<div class="loader_parent">
		<div class="loader" />
	</div>
	<style>
		.loader_parent {
			width: 100%; /* w-full */
			display: flex;
			justify-content: center;
		}
		.loader {
			/* Geometric dimensions */
			width: 50px;
			height: 50px;

			/* Visual definition */
			border: 5px solid #f3f3f3; /* Track color */
			border-top: 5px solid var(--mist-primary); /* Indicator color */
			border-radius: 50%; /* Circular clipping */

			/* Animation properties */
			animation: spin 1s linear infinite;
		}

		@keyframes spin {
			0% {
				transform: rotate(0deg);
			}
			100% {
				transform: rotate(360deg);
			}
		}
	</style>
{/if}
