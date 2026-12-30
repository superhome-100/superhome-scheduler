<script lang="ts">
	import { startTimesHHMM, endTimesHHMM } from '$lib/reservationTimes';
	import { viewMode } from '$lib/stores';
	import { storedDayReservations, storedSettings, storedUser, storedUsers } from '$lib/client/stores';
	import { datetimeToLocalDateStr, timeStrToMin } from '$lib/datetimeUtils';
	import { getContext } from 'svelte';
	import RsvTabs from '$lib/components/RsvTabs.svelte';
	import { badgeColor, getDaySchedule, isOpenForBooking } from '$lib/utils';
	import type { Reservation, ReservationEx } from '$types';
	import type { SettingsManager } from '$lib/settings';

	export let resInfo;
	export let category: 'pool' | 'classroom';
	export let date: string;

	const { open } = getContext('simple-modal');

	const showViewRsvs = (rsvs) => {
		open(RsvTabs, {
			rsvs: rsvs,
			hasForm: true,
			disableModify: $viewMode === 'admin',
			onSubmit: () => {}
		});
	};
	$: assignment = getDaySchedule($storedSettings, $storedDayReservations, date, category);

	const rowHeight = 3;
	const blkMgn = 0.25; // dependent on tailwind margin styling

	const slotsPerHr = (date, category, sm: SettingsManager) => {
		let st = startTimesHHMM(sm, date, category);
		let et = endTimesHHMM(sm, date, category);
		let beg = st[0];
		let end = et[et.length - 1];
		let totalMin = timeStrToMin(end) - timeStrToMin(beg);
		let sph = 60 / (totalMin / st.length);
		return sph;
	};

	$: slotDiv = slotsPerHr(datetimeToLocalDateStr(date), category, $storedSettings);

	const displayTimes = (date, category, sm: SettingsManager) => {
		let dateStr = datetimeToLocalDateStr(date);
		let st = startTimesHHMM(sm, dateStr, category);
		let et = endTimesHHMM(sm, dateStr, category);
		let hrs = [];
		for (let i = 0; i < st.length; i++) {
			if (i % slotDiv == 0) {
				hrs.push(st[i]);
			}
		}
		hrs.push(et[et.length - 1]);
		return hrs;
	};

	const formatTag = (
		rsvs: (Reservation & Partial<Pick<ReservationEx, 'user_json'>>)[],
		nSlots: number,
		width: number,
		slotWidthPx: number,
		mine: number
	) => {
		const course = rsvs[0].resType === 'course';
		const names = (course ? [rsvs[0]] : rsvs).map(
			(r) => r.user_json?.nickname ?? $storedUsers[r.user].nickname
		);
		// Put my name first in shared labels so it stays visible in short time slots.
		if (!course && mine > 0) names.unshift(...names.splice(mine, 1));
		const myLength = mine >= 0 && names.length > 1 ? names[0].length : 0;
		const tag = course ? names[0] + ' +' + rsvs[0].numStudents : names.join(' and ');
		const lines = [];
		let start = 0;
		for (let i = 0; i < nSlots; i++) {
			const pxPerChar = Math.max(1, (i === 0 ? 12 : 11) - 2 * width);
			const maxChar = Math.floor((width * slotWidthPx) / pxPerChar);
			if (start < tag.length) {
				let nChar = Math.min(tag.length - start, maxChar);
				const text = tag.slice(start, start + nChar);
				const split = Math.max(0, myLength - start);
				lines.push({ mine: text.slice(0, split), rest: text.slice(split) });
				start += nChar;
			}
		}
		return lines;
	};

	const spaceStyling = (styleType) => {
		if (styleType == 'single') {
			return 'mx-0.5 rounded-lg';
		} else if (styleType == 'start') {
			return 'ms-0.5 rounded-s-xl';
		} else if (styleType == 'end') {
			return 'me-0.5 rounded-e-xl';
		} else {
			return 'rounded-none';
		}
	};

	let innerWidth = 0;
	$: slotWidthPx = parseInt((innerWidth * 88) / resInfo.resources.length / 100);
	$: isOpen = isOpenForBooking($storedSettings, date, category, null);
</script>

<svelte:window bind:innerWidth />
{#if !isOpen}
	<div class="font-semibold text-3xl text-center">🔒 Closed</div>
{/if}
{#if isOpen || $viewMode === 'admin'}
	{#if assignment.status === 'error'}
		<div class="font-semibold text-red-600 text-xl text-center">Error assigning reservations!</div>
		<div class="text-sm text-center mb-4">Please report this error to the admin</div>
	{/if}
	<div class="hour-grid row text-xs sm:text-base">
		<div class="column w-[12%] m-0 text-center">
			<div style="height: 1lh" />
			{#each displayTimes(date, category, $storedSettings) as t}
				<div class="font-semibold" style="height: {rowHeight}rem">{t}</div>
			{/each}
		</div>
		{#each resInfo.resources as resource, i}
			<div class="column text-center" style="width: {88 / resInfo.resources.length}%">
				<div class="font-semibold">{resInfo.name} {resource}</div>
				{#if assignment.schedule[i]}
					<div style="height: 0.5rem" />
					{#each assignment.schedule[i] as blk}
						{#if blk.blkType === 'rsv'}
							{@const mine = blk.data.findIndex((r) => r.user === $storedUser?.id)}
							<div
								class:my-dive={mine >= 0 && blk.data.length === 1}
								class:my-dive-edge={mine >= 0 && ['single', 'start'].includes(blk.styleType)}
								class="rsv {category} bg-fixed {spaceStyling(
									blk.styleType
								)} mb-1 text-sm cursor-pointer hover:font-semibold"
								style="height: {rowHeight * (blk.nSlots / slotDiv) - blkMgn}rem"
								on:click={showViewRsvs(blk.data)}
							>
								<div class="block indicator w-full">
									{#if ['single', 'end'].includes(blk.styleType)}
										<span class="rsv-indicator {badgeColor(blk.data)}" />
									{/if}
									{#if ['single', 'start'].includes(blk.styleType)}
										{#each formatTag(blk.data, blk.nSlots, blk.width, slotWidthPx, mine) as line}
											<div>{#if line.mine}<span class="my-dive">{line.mine}</span>{/if}{line.rest}</div>
										{/each}
									{/if}
								</div>
							</div>
						{:else}
							<div style="height: {rowHeight * (blk.nSlots / slotDiv)}rem" />
						{/if}
					{/each}
				{/if}
			</div>
		{/each}
	</div>
{/if}
