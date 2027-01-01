<script lang="ts">
	import { viewMode } from '$lib/stores';
	import { getContext } from 'svelte';
	import AdminComment from '$lib/components/AdminComment.svelte';
	import RsvTabs from '$lib/components/RsvTabs.svelte';
	import {
		type Buoy,
		type Submission,
		type OWReservation,
		type ReservationEx,
		ReservationCategory,
		OWTime
	} from '$types';
	import DayOpenWaterSubmissionsCard from './DayOpenWaterSubmissionsCard.svelte';
	import { buoyDesc, isOpenForBooking } from '$lib/utils';
	import { setBuoyToReservations } from '$lib/autoAssign';
	import {
		storedBoatAssignments,
		storedBuoys,
		storedOWAdminComments,
		storedSettings
	} from '$lib/client/stores';
	import toast from 'svelte-french-toast';
	import { assignBuoysToBoats } from '$lib/client/api';

	export let date: string;
	let showPM = false;
	export let reservations: ReservationEx[];
	export let isAmFull: boolean;
	export let isPmFull: boolean;

	$: boatAssignments = $storedBoatAssignments;

	const { open } = getContext('simple-modal');

	const showViewRsvs = (rsvs: ReservationEx[]) => {
		open(RsvTabs, {
			rsvs,
			hasForm: true,
			disableModify: $viewMode === 'admin'
		});
	};

	const showAdminCommentForm = (date: string, buoy: string) => {
		open(AdminComment, { date, buoy });
	};

	$: boats = $storedSettings.getBoats(date);

	const saveAssignments = async (e: any) => {
		e.target.blur();
		let buoy = e.target.id.split('_')[0];
		let boat = e.target.value;
		if (boat === 'null') {
			boat = null;
		}

		const assignments = {
			...boatAssignments,
			[buoy]: boat
		};

		await assignBuoysToBoats(date, assignments);
	};

	const getHeadCount = (rsvs: Submission[]) => {
		return rsvs.reduce((acc, rsv) => acc + (rsv.numStudents ?? 0) + 1, 0);
	};

	// Count everyone in the session, including those without a boat assignment.
	$: amTotal = getHeadCount(reservations.filter((r) => r.owTime === OWTime.AM));
	$: pmTotal = getHeadCount(reservations.filter((r) => r.owTime === OWTime.PM));

	type BuoyGrouping = {
		id: string;
		buoy: Buoy;
		boat?: string | null;
		amReservations: OWReservation[];
		pmReservations: OWReservation[];
		amAdminComment?: string;
		pmAdminComment?: string;
		amHeadCount: number;
		pmHeadCount: number;
	};
	$: buoyGroupings = ((): BuoyGrouping[] => {
		if (!reservations || !$storedBuoys.length) return [];
		const amReservations = setBuoyToReservations(
			$storedBuoys,
			reservations.filter((r) => r.owTime === OWTime.AM) as OWReservation[]
		);
		const pmReservations = setBuoyToReservations(
			$storedBuoys,
			reservations.filter((r) => r.owTime === OWTime.PM) as OWReservation[]
		);
		const comments = $storedOWAdminComments || [];
		return $storedBuoys
			.map((v) => {
				const amComment = comments.find((c) => c.buoy === v.name && c.am_pm === 'AM');
				const pmComment = comments.find((c) => c.buoy === v.name && c.am_pm === 'PM');
				const buoyAmReservation = amReservations.filter((r) => r._buoy === v.name);
				const buoyPmReservation = pmReservations.filter((r) => r._buoy === v.name);
				return {
					id: `group_${v.name}`,
					buoy: v,
					boat: boatAssignments?.[v.name!] || null,
					amReservations: buoyAmReservation,
					pmReservations: buoyPmReservation,
					amAdminComment: amComment?.comment ?? undefined,
					pmAdminComment: pmComment?.comment ?? undefined,
					amHeadCount: getHeadCount(buoyAmReservation),
					pmHeadCount: getHeadCount(buoyPmReservation)
				};
			})
			.filter((v) => v.amReservations.length > 0 || v.pmReservations.length > 0)
			.sort((a, b) => +(a.boat || 0) - +(b.boat || 0));
	})();
	$: buoysToShow = $storedBuoys.filter(
		(b) => b.isActive || buoyGroupings.find((g) => g.buoy.id === b.id)
	);
	$: isAdmin = $viewMode === 'admin';
	$: isOpen = isOpenForBooking($storedSettings, date, ReservationCategory.openwater, null);
	$: isAMOpen = $storedSettings.getOpenwaterAmBookable(date);
	$: isPMOpen = $storedSettings.getOpenwaterPmBookable(date);
</script>

{#if !isOpen}
	<div class="font-semibold text-3xl text-center">🔒 Closed</div>
{/if}
{#if isOpen || isAdmin}
	<section class="ow-grid" class:showPM>
		<div class="session-switch" role="group" aria-label="Displayed session">
			<button aria-pressed={!showPM} on:click={() => (showPM = false)}>
				AM Session <span class="boat-count">{amTotal}</span>
				{!isAMOpen ? ' · Closed' : isAmFull ? ' · Full' : ''}
			</button>
			<button aria-pressed={showPM} on:click={() => (showPM = true)}>
				PM Session <span class="boat-count">{pmTotal}</span>
				{!isPMOpen ? ' · Closed' : isPmFull ? ' · Full' : ''}
			</button>
		</div>
		<header>
			<div class="flex-none w-12 min-w-12">Buoy</div>
			<div class="flex-none text-center" class:w-20={isAdmin} class:w-8={!isAdmin}>Boat</div>
			<div class="session-head am">
				<span>AM</span><span class="desktop-text">&nbsp;Session</span>
				<span class="boat-count">{amTotal}</span>
				{#if !isAMOpen}
					<span class="bg-[#565843] text-white p-2 rounded-md">is closed 🔒</span>
				{:else if isAmFull}
					<span class="bg-status-rejected p-2 rounded-md">is full</span>
				{/if}
				{#if $viewMode === 'admin'}
					<div class="boat-counts" style="margin-top: 0.5rem;">
						<span class="desktop-text">Boats:</span>
						{#each boats as boat (boat)}
							<span class="font-bold ml-1">{boat}</span>
							<span class="boat-count"
								>{buoyGroupings
									.filter((g) => g.boat === boat)
									.reduce((a, b) => a + b.amHeadCount, 0)}</span
							>
						{/each}
					</div>
				{/if}
			</div>
			<div class="session-head pm">
				<span>PM</span><span class="desktop-text">&nbsp;Session</span>
				<span class="boat-count">{pmTotal}</span>
				{#if !isPMOpen}
					<span class="bg-[#565843] text-white p-2 rounded-md">is closed 🔒</span>
				{:else if isPmFull}
					<span class="bg-status-rejected p-2 rounded-md">is full</span>
				{/if}
				{#if $viewMode === 'admin'}
					<div class="boat-counts" style="margin-top: 0.5rem;">
						<span class="desktop-text">Boats:</span>
						{#each boats as boat (boat)}
							<span class="font-bold ml-1">{boat}</span>
							<span class="boat-count"
								>{buoyGroupings
									.filter((g) => g.boat === boat)
									.reduce((a, b) => a + b.pmHeadCount, 0)}</span
							>
						{/each}
					</div>
				{/if}
			</div>
		</header>
		{#if !buoyGroupings.length}
			<p class="empty-session">No reservations for this day.</p>
		{:else if !buoyGroupings.some( (g) => (showPM ? g.pmReservations.length : g.amReservations.length) )}
			<p class="empty-session mobile-only">No reservations for this session.</p>
		{/if}
		<ul class="flex flex-col gap-0.5 sm:gap-3">
			{#each buoyGroupings as grouping (grouping.id)}
				<li
					class="ow-row"
					class:emptyAM={!grouping.amReservations.length}
					class:emptyPM={!grouping.pmReservations.length}
				>
					<div class="flex-none w-12 min-w-12">
						<button
							type="button"
							class="cursor-pointer font-semibold text-center p-0 border-none bg-transparent block w-full"
							on:click={() => isAdmin && showAdminCommentForm(date, grouping.buoy.name)}
						>
							<span>{grouping.buoy.name}</span>
							<br />
							<span class="text-xs">{buoyDesc(grouping.buoy)}</span>
						</button>
					</div>
					<div class="flex-none px-2 text-center" class:w-20={isAdmin} class:w-8={!isAdmin}>
						{#if $viewMode === 'admin'}
							<select
								aria-label={'Boat for ' + grouping.buoy.name}
								class="boat_select text-sm h-8 w-8 xs:text-xl xs:h-8 xs:w-8 text-center"
								name={grouping.buoy.name + '_boat'}
								id={grouping.buoy.name + '_boat'}
								bind:value={grouping.boat}
								on:input={async (e) => {
									toast
										.promise(saveAssignments(e), {
											loading: 'Changing boat assignments...',
											success: 'Changed boat assignments',
											error: 'Failed changing boat assignments'
										})
										.catch((e) => console.warn('boat-assignment', grouping.buoy.name));
								}}
							>
								<option value="null">-</option>
								{#each boats as boat (boat)}
									<option value={boat}>{boat}</option>
								{/each}
							</select>
						{:else}
							{grouping.boat || '-'}
						{/if}
					</div>
					<div class="session-pair">
						<div class="am">
							<DayOpenWaterSubmissionsCard
								{buoysToShow}
								submissions={grouping.amReservations || []}
								onClick={() => {
									showViewRsvs(grouping.amReservations || []);
								}}
								adminComment={grouping.amAdminComment}
								adminView={isAdmin}
							/>
						</div>
						<div class="pm">
							<DayOpenWaterSubmissionsCard
								{buoysToShow}
								submissions={grouping.pmReservations || []}
								onClick={() => {
									showViewRsvs(grouping.pmReservations || []);
								}}
								adminComment={grouping.pmAdminComment}
								adminView={isAdmin}
							/>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.ow-grid {
		background: var(--mist-card);
		border: 1px solid var(--mist-line);
		border-radius: 14px;
		box-shadow: var(--mist-shadow);
	}
	header,
	.ow-row {
		display: flex;
		align-items: center;
		gap: 8px;
		text-align: center;
		padding: 10px 12px;
	}
	header {
		background: var(--mist-soft);
		border-radius: 14px 14px 0 0;
		font-weight: 600;
		color: var(--mist-sub);
		font-size: 14px;
	}
	.ow-grid > ul {
		gap: 0;
	}
	.ow-row {
		border-top: 1px solid var(--mist-line);
	}
	.ow-row > div:first-child,
	header > div:first-child {
		width: 64px;
		overflow-wrap: anywhere;
	}
	.ow-row button {
		background: var(--mist-soft);
		padding: 4px;
		font-size: 16px;
		line-height: 1.15;
	}
	.ow-row button span:last-child {
		color: var(--mist-sub);
		font-weight: 500;
	}
	.ow-row .boat_select {
		width: 100%;
		border: 1px solid var(--mist-border);
		margin: 0;
		height: 38px;
		border-radius: 8px;
		font-size: 16px;
		padding: 0 16px 0 2px;
		background-position: right 2px center;
		color: var(--mist-ink);
		background-color: var(--mist-card);
	}
	.session-head {
		flex: 1 1 0;
		min-width: 0;
	}
	.boat-counts {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		font-size: 13px;
	}
	.boat-count {
		background: var(--mist-tint);
		padding: 1px 5px;
		border-radius: 5px;
		color: var(--mist-link);
	}
	.session-pair {
		min-width: 0;
		flex: 1;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		text-align: left;
	}
	.session-pair > div:empty::before {
		content: '—';
		display: block;
		text-align: center;
		color: var(--mist-sub);
	}
	.session-switch,
	.mobile-only {
		display: none;
	}
	.empty-session {
		padding: 32px 10px;
		text-align: center;
		color: var(--mist-sub);
	}
	@media (max-width: 700px) {
		.session-head > .boat-count {
			display: none;
		}
		.session-switch {
			display: flex;
			gap: 4px;
			margin: 8px;
			padding: 3px;
			border-radius: 10px;
			background: var(--mist-soft);
		}
		.session-switch button {
			flex: 1;
			background: transparent;
			color: var(--mist-sub);
			padding: 9px 2px;
			font-size: 14px;
			font-weight: 600;
		}
		.session-switch [aria-pressed='true'] {
			background: var(--mist-primary);
			color: white;
			box-shadow: var(--mist-shadow);
		}
		.session-pair {
			display: block;
		}
		.mobile-only {
			display: block;
		}
		.ow-grid:not(.showPM) .pm,
		.showPM .am,
		.ow-grid:not(.showPM) .emptyAM,
		.showPM .emptyPM {
			display: none;
		}
		header,
		.ow-row {
			padding: 8px 5px;
			gap: 4px;
			font-size: 13px;
		}
		header > div:first-child,
		.ow-row > div:first-child {
			width: 54px;
		}
		header > div:nth-child(2),
		.ow-row > div:nth-child(2) {
			width: 52px;
			padding: 0;
		}
	}
</style>
