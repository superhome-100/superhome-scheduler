<script lang="ts">
	import ResFormGeneric from '$lib/components/ResFormGeneric.svelte';
	import { startTimesHHMM, endTimesHHMM, beforeResCutoff } from '$lib/reservationTimes';
	import { timeStrToMin, getYYYYMMDD } from '$lib/datetimeUtils';
	import { canSubmit } from '$lib/stores';
	import { adminView, resTypeModDisabled } from '$lib/utils';
	import { ReservationType } from '$types';
	import type { ReservationEx, ReservationCategoryT } from '$types';
	import InputLabel from './tiny_components/InputLabel.svelte';
	import { storedSettings, storedUser } from '$lib/client/stores';
	import { bookingClock } from '$lib/client/clock';

	export let category: ReservationCategoryT = 'pool';
	export let rsv: ReservationEx | null = null;
	export let dayStr: string = rsv?.date || getYYYYMMDD();
	export let resType: null | 'course' | 'autonomous' = null;
	export let viewOnly = false;
	export let restrictModify = false;
	export let maxNumStudents = 6;
	export let maxTimeHours = 4;
	export let error = '';

	let disabled = viewOnly || restrictModify;

	let lanes = $storedSettings.getPoolLanes(dayStr);
	let rooms = $storedSettings.getClassrooms(dayStr);

	$: allStarts = startTimesHHMM($storedSettings, dayStr, category);
	$: starts = !disabled && dayStr === getYYYYMMDD($bookingClock)
		? allStarts.filter((time) => beforeResCutoff($storedSettings, dayStr, time, category, $bookingClock))
		: allStarts;

	let chosenStart = rsv?.startTime.substring(0, 5);
	let chosenEnd = rsv?.endTime.substring(0, 5);
	$: if (!chosenStart && starts.length) chosenStart = starts[0];
	$: expired = !disabled && !!chosenStart && !starts.includes(chosenStart);
	$: ends = endTimesHHMM($storedSettings, dayStr, category).filter(
		(time) => chosenStart && validEndTime(chosenStart, time)
	);
	$: if (!disabled && ends.length && (!chosenEnd || !ends.includes(chosenEnd))) {
		chosenEnd = ends[0];
	}

	let autoOrCourse =
		rsv == null ? (resType == null ? ReservationType.autonomous : resType) : rsv.resType;

	let numStudents = rsv == null || rsv.resType !== ReservationType.course ? 1 : rsv.numStudents;

	$canSubmit = true;
	$: showBuddyFields = autoOrCourse === 'autonomous';

	function validEndTime(startTime: string, endTime: string) {
		let start = timeStrToMin(startTime);
		let end = timeStrToMin(endTime);
		return end > start && end - start <= maxTimeHours * 60;
	}
</script>

<ResFormGeneric
	{error}
	{viewOnly}
	{restrictModify}
	{showBuddyFields}
	extendDisabled={!disabled && (expired || !starts.length || !ends.length)}
	bind:dayStr
	bind:category
	{rsv}
>
	<svelte:fragment slot="sessionTime">
		<InputLabel forInput="formStart" label="Start Time">
			<select id="formStart" class="w-full" {disabled} bind:value={chosenStart} name="startTime" required>
				{#if expired}
					<option disabled value={chosenStart}>{chosenStart} (unavailable)</option>
				{/if}
				{#each starts as t (t)}
					<option value={t}>{t}</option>
				{/each}
			</select>
			{#if expired && starts.length}
				<div role="alert">Please choose a new start time.</div>
			{/if}
		</InputLabel>
	</svelte:fragment>
	<svelte:fragment slot="inputExtension">
		<InputLabel forInput="formEnd" label="End Time">
			<select id="formEnd" class="w-full" {disabled} name="endTime" bind:value={chosenEnd} required>
				{#each ends as t (t)}
					<option value={t}>{t}</option>
				{/each}
			</select>
		</InputLabel>

		{#if adminView($storedUser, viewOnly) && category === 'pool'}
			<InputLabel forInput="formLane" label="Lane">
				<!-- admin lane/room assignments are disabled due to the possibility that
			a fixed assignment could make it impossible to auto-assign the remaining reservations -->
				<select id="formLane" name="lane" class="w-full" value={rsv?.lanes[0]}>
					<option value="auto">Auto</option>
					{#each lanes as lane (lane)}
						<option value={lane}>{lane}</option>
					{/each}
				</select>
			</InputLabel>
		{/if}
		{#if adminView($storedUser, viewOnly) && category === 'classroom'}
			<InputLabel forInput="formRoom" label="Room">
				<select id="formRoom" name="room" class="w-full" value={rsv.room}>
					<option value="auto">Auto</option>
					{#each rooms as room (room)}
						<option value={room}>{room}</option>
					{/each}
				</select>
			</InputLabel>
		{/if}

		<InputLabel forInput="formResType" label="Type">
			{#if viewOnly || resType != null || resTypeModDisabled(rsv)}
				<input type="hidden" name="resType" value={autoOrCourse} />
			{/if}
			<select
				id="formResType"
				class="w-full"
				disabled={viewOnly || resType != null || resTypeModDisabled(rsv)}
				bind:value={autoOrCourse}
				name="resType"
			>
				<option value="autonomous">Autonomous</option>
				<option value="course">Coaching Student</option>
			</select>
			{#if resType != null}
				<input type="hidden" name="resType" value={resType} />
			{/if}
		</InputLabel>

		{#if autoOrCourse === 'course'}
			<InputLabel forInput="formNumStudents" label="# Students">
				<select disabled={viewOnly} value={numStudents} name="numStudents">
					{#each [...Array(restrictModify ? numStudents : maxNumStudents).keys()] as n (n)}
						<option value={n + 1}>{n + 1}</option>
					{/each}
				</select>
			</InputLabel>
		{/if}
	</svelte:fragment>
</ResFormGeneric>
