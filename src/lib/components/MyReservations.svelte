<script lang="ts">
	import { beforeCancelCutoff } from '$lib/reservationTimes';
	import { dayjs, timeStrToMin } from '$lib/datetimeUtils';
	import { getContext } from 'svelte';
	import Modal from './Modal.svelte';
	import CancelDialog from './CancelDialog.svelte';
	import RsvTabs from './RsvTabs.svelte';
	import type { Reservation, ReservationEx, ReservationPeriod } from '$types';
	import NavIcon from './NavIcon.svelte';
	import Chevron from './Chevron.svelte';
	import { ReservationStatus } from '$types';
	import { bookingClock } from '$lib/client/clock';
	import { storedSettings } from '$lib/client/stores';
	import { displayStatus } from '$lib/utils';

	export let resPeriod: ReservationPeriod;
	export let reservations: ReservationEx[];
	export let isLoading: boolean;

	const categories: Record<string, string> = {
		openwater: 'Open Water',
		pool: 'Pool',
		classroom: 'Classroom'
	};
	const types: Record<string, string> = {
		autonomous: 'Autonomous',
		course: 'Coaching Student',
		proSafety: 'Pro-Safety',
		autonomousPlatform: 'Autonomous on Platform',
		autonomousPlatformCBS: 'Platform + CBS',
		competitionSetupCBS: 'Competition-Setup Training',
		cbs: 'CBS'
	};

	function description(rsv: Reservation) {
		if (rsv.resType === 'course') return types.course + ' +' + rsv.numStudents;
		if (rsv.category === 'openwater' && rsv.resType === 'autonomous') return 'Autonomous on Buoy';
		return types[rsv.resType] ?? rsv.resType;
	}

	const { open } = getContext('simple-modal') as { open: (component: any, props: any) => void };

	const showViewRsv = (rsv: ReservationEx) => {
		open(RsvTabs, {
			rsvs: [rsv],
			hasForm: true
		});
	};

	const sortChronologically = (rsvs: ReservationEx[], resPeriod: ReservationPeriod) => {
		let sign = resPeriod === 'upcoming' ? 1 : -1;
		return rsvs.sort((a, b) => {
			if (a.date > b.date) {
				return sign;
			} else if (a.date === b.date && timeStrToMin(a.startTime) > timeStrToMin(b.startTime)) {
				return sign;
			} else {
				return -sign;
			}
		});
	};

	type ReservationsByMonth = {
		month: string;
		rsvs: ReservationEx[];
	};

	const groupRsvs = (
		resPeriod: ReservationPeriod,
		rsvs: ReservationEx[]
	): ReservationsByMonth[] => {
		const sorted = sortChronologically(rsvs, resPeriod);

		return sorted.reduce((grps, rsv) => {
			const month = dayjs.utc(rsv.date).format('MMMM YYYY');
			const monthGroup = grps.find((g) => g.month === month);
			if (monthGroup) {
				monthGroup.rsvs.push(rsv);
			} else {
				grps.push({
					month: month,
					rsvs: [rsv]
				});
			}
			return grps;
		}, [] as ReservationsByMonth[]);
	};

	$: rsvGroups = groupRsvs(resPeriod, reservations);

	let expandedMonths = new Set<string>();

	function toggleMonth(month: string) {
		const next = new Set(expandedMonths);
		if (next.has(month)) next.delete(month);
		else next.add(month);
		expandedMonths = next;
	}

	const amountFormat = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 });

	const totalThisMonth = (rsvs: Reservation[]): number => {
		return rsvs.reduce((acc, rsv) => acc + (rsv.price ?? 0), 0);
	};
</script>

{#if isLoading}
	<p class="blank-list">Loading reservations…</p>
{:else if rsvGroups.length === 0}
	<div class="blank-list">
		<NavIcon name="calendar" />
		<p>No {resPeriod === 'upcoming' ? 'upcoming' : 'completed'} reservations</p>
	</div>
{/if}
{#each rsvGroups as { month, rsvs } (month)}
	{@const expanded = resPeriod === 'upcoming' || expandedMonths.has(month)}
	<section class="bookings" class:completed={resPeriod === 'past'}>
		{#if resPeriod === 'past'}
			<h2>
				<button
					type="button"
					class="month-toggle"
					aria-expanded={expanded}
					on:click={() => toggleMonth(month)}
				>
					<span class="arrow" aria-hidden="true"><Chevron direction="right" /></span>
					<span class="month-name">{month}</span>
					<span class="month-count">{rsvs.length} {rsvs.length === 1 ? 'booking' : 'bookings'}</span
					>
					<span class="month-total"
						>Total <strong>₱{amountFormat.format(totalThisMonth(rsvs))}</strong></span
					>
				</button>
			</h2>
		{:else}
			<header><h2>{month}</h2></header>
		{/if}
		{#each expanded ? rsvs : [] as rsv (rsv.id)}
			<article>
				<button class="booking" on:click={() => showViewRsv(rsv)}>
					<time datetime={rsv.date}
						>{dayjs.utc(rsv.date).format('ddd')}<b>{dayjs.utc(rsv.date).format('DD')}</b></time
					>
					<span class="booking-info {rsv.category}">
						<NavIcon name={rsv.category} />
						<span
							><strong>{categories[rsv.category]}</strong><small
								>{description(rsv)}{rsv.category === 'openwater'
									? ' · ' + rsv.maxDepth + ' m'
									: ''}</small
							></span
						>
					</span>
					<span class="session-time"
						>{rsv.category === 'openwater'
							? rsv.owTime + ' Session'
							: rsv.startTime.slice(0, 5) + ' – ' + rsv.endTime.slice(0, 5)}</span
					>
					<span class="booking-state {rsv.status}">{displayStatus(rsv.status)}</span>
				</button>
				{#if beforeCancelCutoff($storedSettings, rsv.date, rsv.startTime, rsv.category, $bookingClock) && (rsv.status === ReservationStatus.confirmed || rsv.status === ReservationStatus.pending)}
					<Modal><CancelDialog {rsv} /></Modal>
				{:else}
					<span class="price">{rsv.price == null ? 'TBD' : '₱' + rsv.price}</span>
				{/if}
			</article>
		{/each}
	</section>
{/each}

<style>
	.blank-list {
		padding: 4rem 1rem;
		background: var(--mist-card);
		border: 1px solid var(--mist-line);
		border-radius: 16px;
		color: var(--mist-sub);
		display: grid;
		justify-items: center;
		gap: 12px;
	}
	.bookings {
		text-align: left;
		margin: 24px 0;
	}
	header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px 12px;
		margin-bottom: 12px;
	}
	h2 {
		color: var(--mist-sub);
		font-size: 17px;
		font-weight: 600;
		margin: 0;
	}
	.bookings.completed {
		margin: 12px 0;
	}
	.month-toggle {
		width: 100%;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas: 'arrow month total' 'arrow count total';
		align-items: center;
		gap: 2px 10px;
		padding: 12px 16px;
		text-align: left;
		color: var(--mist-ink);
		background: var(--mist-card);
		border: 1px solid var(--mist-line);
		border-radius: 14px;
		box-shadow: var(--mist-shadow);
	}
	.month-toggle:hover,
	.month-toggle[aria-expanded='true'] {
		border-color: var(--mist-primary);
	}
	.completed h2 + article {
		margin-top: 12px;
	}
	.arrow {
		grid-area: arrow;
		color: var(--mist-link);
	}
	.month-toggle[aria-expanded='true'] .arrow {
		transform: rotate(90deg);
	}
	.month-name {
		grid-area: month;
	}
	.month-count {
		grid-area: count;
		font-size: 14px;
		font-weight: 450;
		color: var(--mist-sub);
	}
	.month-total {
		grid-area: total;
		display: flex;
		align-items: baseline;
		gap: 8px;
		margin: 0 0 0 auto;
		padding: 5px 12px;
		border-radius: 9px;
		background: var(--mist-tint);
		color: var(--mist-link);
		font-size: 14px;
		font-weight: 600;
	}
	.month-total strong {
		font-size: 16px;
		font-weight: 700;
		color: inherit;
	}
	@media (min-width: 600px) {
		.month-toggle {
			grid-template-columns: auto 1fr auto 1fr;
			grid-template-areas: 'arrow month count total';
			padding-block: 16px;
		}
	}
	@media (max-width: 480px) {
		.month-toggle {
			padding: 10px;
			column-gap: 6px;
		}
		.arrow :global(svg) {
			width: 18px;
			height: 18px;
		}
		.month-count {
			font-size: 13px;
		}
		.month-toggle .month-total {
			flex-direction: column;
			align-items: flex-end;
			font-size: 12px;
			line-height: 1.3;
			gap: 0;
		}
	}
	article {
		display: flex;
		align-items: center;
		background: var(--mist-card);
		border: 1px solid var(--mist-line);
		border-radius: 14px;
		box-shadow: var(--mist-shadow);
		margin-bottom: 12px;
		padding-right: 12px;
	}
	article:hover {
		border-color: var(--mist-primary);
	}
	.booking {
		background: none;
		border: 0;
		display: grid;
		align-items: center;
		flex: 1;
		min-width: 0;
		grid-template-columns: 56px minmax(0, 1fr) 128px 120px;
		text-align: left;
		gap: 16px;
		padding: 18px;
		color: var(--mist-ink);
		font-size: 15px;
	}
	time {
		background: var(--mist-soft);
		border-radius: 10px;
		padding: 6px;
		text-align: center;
		font-weight: 600;
		font-size: 12px;
		text-transform: uppercase;
		color: var(--mist-sub);
	}
	time b {
		display: block;
		font-size: 23px;
		line-height: 1.2;
		color: var(--mist-ink);
	}
	.booking-info {
		display: flex;
		gap: 12px;
		align-items: center;
		overflow-wrap: anywhere;
	}
	.booking-info :global(svg) {
		color: var(--mist-link);
		flex-shrink: 0;
		width: 26px;
		height: 26px;
	}
	.pool :global(svg) {
		color: #34948e;
	}
	.classroom :global(svg) {
		color: #877eb2;
	}
	small {
		display: block;
		color: var(--mist-sub);
		font-size: 13px;
	}
	strong {
		font-size: 17px;
	}
	.booking-state {
		display: flex;
		align-items: center;
		gap: 6px;
		text-transform: capitalize;
		color: var(--mist-sub);
	}
	.booking-state:before {
		content: '';
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: currentColor;
		flex-shrink: 0;
	}
	.confirmed {
		color: var(--mist-ok);
	}
	.pending,
	.canceled_with_fee {
		color: var(--mist-warn);
	}
	.rejected {
		color: var(--mist-danger);
	}
	.price {
		color: var(--mist-sub);
		font-weight: 600;
		text-align: right;
	}
	article :global(.cancel-rsv) {
		background: var(--mist-soft);
		color: var(--mist-danger);
		padding: 12px;
	}
	@media (max-width: 820px), (min-width: 1024px) and (max-width: 1180px) {
		.booking {
			grid-template-columns: 44px auto 1fr;
			gap: 6px 9px;
			padding: 12px 8px;
			font-size: 12px;
		}
		time {
			grid-row: 1/3;
		}
		.booking-info {
			grid-column: 2/-1;
			gap: 7px;
		}
		strong {
			font-size: 15px;
		}
		.booking-info :global(svg) {
			width: 19px;
			height: 19px;
		}
		article {
			padding-right: 5px;
		}
		small,
		.price {
			font-size: 12px;
		}
	}
	@media (max-width: 390px) {
		h2 {
			font-size: 15px;
		}
		.month-total {
			padding: 4px 8px;
		}
		.booking {
			grid-template-columns: 40px 1fr;
		}
		time {
			grid-row: 1/4;
		}
		.session-time,
		.booking-state {
			grid-column: 2;
		}
	}
</style>
