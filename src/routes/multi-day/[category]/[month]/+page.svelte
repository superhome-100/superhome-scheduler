<script lang="ts">
	import { swipe } from 'svelte-gestures';
	import DayOfMonth from '$lib/components/DayOfMonth.svelte';
	import CalendarCategories from '$lib/components/CalendarCategories.svelte';
	import ReservationDialog from '$lib/components/ReservationDialog.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Chevron from '$lib/components/Chevron.svelte';
	import { getYYYYMM, getYYYYMMDD, dayjs } from '$lib/datetimeUtils';
	import { CATEGORIES } from '$lib/constants';
	import type { ReservationCategory } from '$types';
	import { pushState } from '$app/navigation';
	import { storedCurrentDay } from '$lib/client/clock';
	import {
		storedReservationsSummary,
		storedReservationsSummary_param,
		storedUser
	} from '$lib/client/stores';

	// svelte-ignore unused-export-let
	export let params;
	export let data;

	let categories = [...CATEGORIES];

	$: category = data.category as ReservationCategory;
	$: day = dayjs.utc(data.month.substring(0, 7) + '-01');

	function getWeeksInMonth(startOfMonth: dayjs.Dayjs) {
		const endOfMonth = startOfMonth.endOf('month');

		let date = startOfMonth.startOf('week');
		const weeks = [];

		while (date <= endOfMonth) {
			const days = Array(7)
				.fill(0)
				.map((_, i) => date.add(i, 'day'));
			weeks.push(days);
			date = date.add(1, 'week');
		}

		return weeks;
	}

	$: monthDates = getWeeksInMonth(day);

	$: {
		const firstWeek = monthDates[0];
		const lastWeek = monthDates[monthDates.length - 1];
		if (lastWeek.length > 0) {
			storedReservationsSummary_param.set({
				startDay: getYYYYMMDD(firstWeek[0]),
				endDay: getYYYYMMDD(lastWeek[lastWeek.length - 1])
			});
		}
	}

	function prevMonth() {
		day = day.subtract(1, 'month');
		pushState(`/multi-day/${category}/${getYYYYMM(day)}`, { showModal: false });
	}

	function nextMonth() {
		day = day.add(1, 'month');
		pushState(`/multi-day/${category}/${getYYYYMM(day)}`, { showModal: false });
	}

	let modalOpened = false;

	function handleKeypress(e) {
		const { tagName } = e.target;
		const isEditable = e.target.isContentEditable;

		// Filter out inputs, textareas, and contenteditable elements
		if (tagName === 'INPUT' || tagName === 'TEXTAREA' || isEditable) {
			return;
		}

		if (!modalOpened) {
			if (e.keyCode == 37) {
				// left arrow key
				prevMonth();
			} else if (e.keyCode == 39) {
				// right arrow key
				nextMonth();
			} else if (e.keyCode == 40) {
				// down arrow
				let i = categories.indexOf(category);
				i = (i + 1) % categories.length;
				category = categories[i] as ReservationCategory;
				pushState(`/multi-day/${category}/${getYYYYMM(day)}`, { showModal: false });
			} else if (e.keyCode == 38) {
				// up arrow
				let i = categories.indexOf(category);
				i = (categories.length + i - 1) % categories.length;
				category = categories[i] as ReservationCategory;
				pushState(`/multi-day/${category}/${getYYYYMM(day)}`, { showModal: false });
			} else if (e.keyCode == 84) {
				// letter 't'
				day = dayjs.utc(getYYYYMM() + '-01');
				pushState(`/multi-day/${category}/${getYYYYMM(day)}`, { showModal: false });
			}
		}
	}

	function swipeHandler(event) {
		if (!modalOpened) {
			if (event.detail.direction === 'left') {
				nextMonth();
			} else if (event.detail.direction === 'right') {
				prevMonth();
			}
		}
	}
</script>

<svelte:window on:keydown={handleKeypress} />

{#if $storedUser}
	<div class="calendar-tools">
		<CalendarCategories {category} month={getYYYYMM(day)} />
		<div class="date-step">
			<span on:click={prevMonth} on:keypress={prevMonth} class="cursor-pointer">
				<Chevron direction="left" svgClass="h-6 w-6" />
			</span>
			<span on:click={nextMonth} on:keypress={nextMonth} class="cursor-pointer">
				<Chevron direction="right" svgClass="h-6 w-6" />
			</span>
			<span class="text-2xl"
				>{day.format(day.year() === Number($storedCurrentDay.slice(0, 4)) ? 'MMMM' : 'MMMM YYYY')}</span
			>
		</div>
		<span class="">
			<Modal on:open={() => (modalOpened = true)} on:close={() => (modalOpened = false)}
				><ReservationDialog {category} /></Modal
			>
		</span>
	</div>
	<div
		use:swipe={{ timeframe: 300, minSwipeDistance: 10, touchAction: 'pan-y' }}
		on:swipe={swipeHandler}
	>
		<table class="calendar table-fixed border-collapse w-full">
			<thead>
				<tr>
					<th>S</th>
					<th>M</th>
					<th>T</th>
					<th>W</th>
					<th>T</th>
					<th>F</th>
					<th>S</th>
				</tr>
			</thead>
			<tbody>
				{#each monthDates as week}
					<tr>
						{#each week as date}
							<td
								class={`border-${category}-bg-to align-top h-24 xs:h-24 border border-solid ${
									!date.isSame(day, 'month') && 'opacity-20 border-opacity-20'
								}`}
							>
								<DayOfMonth
									date={getYYYYMMDD(date)}
									{category}
									summary={$storedReservationsSummary[getYYYYMMDD(date)]}
								/>
							</td>
						{/each}
					</tr><tr />
				{/each}
			</tbody>
		</table>
	</div>
{/if}
