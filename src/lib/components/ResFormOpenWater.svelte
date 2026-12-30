<script lang="ts">
	import { canSubmit } from '$lib/stores';
	import {
		adminView,
		buoyDesc,
		isAutoPlatformAvailableOnThisDate,
		isAutoPlatformCbsAvailableOnThisDate,
		isCbsAvailableOnThisDate,
		isMyReservation,
		isProSafetyAvailableOnThisDate,
		resTypeModDisabled
	} from '$lib/utils';
	import ResFormGeneric from '$lib/components/ResFormGeneric.svelte';
	import type { ReservationEx } from '$types';
	import { OWTime, ReservationCategory, ReservationType } from '$types';
	import { getYYYYMMDD } from '$lib/datetimeUtils';
	import InputLabel from './tiny_components/InputLabel.svelte';
	import { ow_am_full, ow_pm_full } from '$lib/dateSettings';
	import { displayTag } from '../../lib/utils';
	import {
		storedSettings,
		storedDaySettings,
		storedDayReservations,
		storedUser,
		storedBuoys
	} from '$lib/client/stores';

	export let rsv: (ReservationEx & { maxDepth: number }) | null = null;
	export let dayStr: string = rsv?.date || getYYYYMMDD();
	export let category: ReservationCategory = ReservationCategory.openwater;
	export let viewOnly = false;
	export let restrictModify = false;
	export let error = '';

	let disabled = viewOnly || restrictModify;

	const previousMaxDepthKey = 'superhome-scheduler.previousMaxDepth';
	let resType: ReservationType =
		rsv == null ? ReservationType.autonomous : (rsv?.resType as ReservationType);
	let maxDepth = rsv?.maxDepth ?? (Number(localStorage.getItem(previousMaxDepthKey)) || undefined);
	let owTime = (rsv?.owTime as OWTime) ?? OWTime.AM;
	let numStudents = rsv?.resType !== ReservationType.course ? 1 : rsv.numStudents;
	let preferAM = rsv?.attributes?.preferAM ?? false;
	let pulley = rsv?.pulley ?? true;
	let extraBottomWeight = rsv?.extraBottomWeight || false;
	let bottomPlate = rsv == null ? true : rsv.bottomPlate ?? false;
	let largeBuoy = rsv == null ? true : rsv.largeBuoy ?? false;
	let discipline = rsv?.attributes?.discipline ?? rsv?.attributes?.cbs_discipline ?? undefined;
	let diveTime = rsv?.attributes?.diveTime ?? rsv?.attributes?.cbs_diveTime ?? undefined;
	let allowAutoAdjust = rsv?.allowAutoAdjust ?? true;

	function checkSubmit() {
		$canSubmit = maxDepth > 1;
	}
	checkSubmit();

	$: ((d) => {
		localStorage.setItem(previousMaxDepthKey, `${d}`);
	})(maxDepth);

	$: showBuddyFields = [
		ReservationType.autonomous,
		ReservationType.autonomousPlatform,
		ReservationType.autonomousPlatformCBS
	].includes(resType);

	$: isCbsAvailable = isCbsAvailableOnThisDate($storedSettings, dayStr);
	$: isPlatformAvailable = isAutoPlatformAvailableOnThisDate($storedSettings, dayStr);
	$: isPlatformCbsAvailable = isAutoPlatformCbsAvailableOnThisDate($storedSettings, dayStr);
	$: keepOriginalType = rsv != null && (viewOnly || rsv.date === dayStr);
	$: isProSafetyAvailable = isProSafetyAvailableOnThisDate($storedSettings, dayStr);

	$: isAdminView = adminView($storedUser, viewOnly);

	const buoyIsAssignedTo = (buoyName: string, reservations: ReservationEx[]) => {
		const filteredReservations = reservations.filter(
			(other) => other.owTime === rsv?.owTime && other.buoy === buoyName
		);

		return filteredReservations.map((r) => displayTag(r, isAdminView)).join(', ');
	};

	const minMax: Record<ReservationType, { min: number; max: number }> = {
		[ReservationType.course]: {
			min: 0,
			max: 89
		},
		[ReservationType.autonomous]: {
			min: 15,
			max: 89
		},
		[ReservationType.autonomousPlatform]: {
			min: 15,
			max: 99
		},
		[ReservationType.autonomousPlatformCBS]: {
			min: 90,
			max: 130
		},
		[ReservationType.cbs]: {
			min: 15,
			max: 130
		},
		[ReservationType.proSafety]: {
			min: 0,
			max: 130
		},
		[ReservationType.competitionSetupCBS]: {
			min: 15,
			max: 130
		}
	};

	$: isAmFull = $storedDaySettings[ow_am_full];
	$: isPmFull = $storedDaySettings[ow_pm_full];

	$: buoysToShow = $storedBuoys.filter((b) => b.isActive || rsv?.buoy === b.name);
</script>

<ResFormGeneric
	{error}
	{viewOnly}
	{restrictModify}
	{showBuddyFields}
	bind:dayStr
	bind:category
	bind:owTime
	{rsv}
	extendDisabled={((isAmFull && owTime === 'AM') || (isPmFull && owTime === 'PM')) && !rsv}
>
	<svelte:fragment slot="sessionTime">
		<InputLabel label="Time" forInput="formOwTime">
			<div>
				<div class="time-picker" role="group" aria-label="Time">
					{#each [OWTime.AM, OWTime.PM] as session}
						<button
							type="button"
							id={session === OWTime.AM ? 'formOwTime' : 'formOwPm'}
							{disabled}
							aria-pressed={session === owTime}
							on:click={() => (owTime = session)}>{session}</button
						>
					{/each}
				</div>
				<input type="hidden" name="owTimeManual" value={owTime} {disabled} />
				<input type="hidden" name="owTime" value={owTime} />
				{#if isAmFull && owTime === OWTime.AM}
					<header class="bg-status-rejected p-2 rounded-md">
						Morning session is full please book in the afternoon/PM instead.
					</header>
				{:else if isPmFull && owTime === OWTime.PM}
					<header class="bg-status-rejected p-2 rounded-md">
						Afternoon session is full, try to book for AM or another day instead.
					</header>
				{/if}
			</div>
		</InputLabel>
	</svelte:fragment>
	<svelte:fragment slot="inputExtension">
		<InputLabel label="Type" forInput="formResType">
			<select
				id="formResType"
				required
				disabled={viewOnly || resTypeModDisabled(rsv)}
				bind:value={resType}
				name="resType"
				class="w-full"
			>
				<option value="course">Coaching Student</option>
				<option value="autonomous">Autonomous on Buoy (0-89m)</option>
				{#if isPlatformAvailable || (keepOriginalType && rsv?.resType === 'autonomousPlatform')}
					<option value="autonomousPlatform">Autonomous on Platform (0-99m)</option>
				{/if}
				{#if isCbsAvailable || (keepOriginalType && rsv?.resType === 'competitionSetupCBS')}
					<option value="competitionSetupCBS">Competition-Setup Training (0-130m)</option>
				{/if}
				{#if isPlatformCbsAvailable || (keepOriginalType && rsv?.resType === 'autonomousPlatformCBS')}
					<option value="autonomousPlatformCBS">Autonomous on Platform+CBS (90-130m)</option>
				{/if}
				{#if isProSafetyAvailable}
					<option value="proSafety">Pay for Pro-Safety</option>
				{/if}
			</select>
			{#if viewOnly || resTypeModDisabled(rsv)}
				<input type="hidden" name="resType" value={resType} />
			{/if}
		</InputLabel>

		{#if adminView($storedUser, viewOnly)}
			<InputLabel label="Buoy" forInput="formBuoy">
				<select class="w-full" id="formBuoy" name="buoy" value={rsv?.buoy}>
					<option value="auto">Auto</option>
					{#each buoysToShow as buoy (buoy.id)}
						<option value={buoy.name}
							>{buoy.name + ' - ' + buoyDesc(buoy)} - [{buoyIsAssignedTo(
								buoy?.name,
								$storedDayReservations
							)}]</option
						>
					{/each}
				</select>
			</InputLabel>
		{/if}

		{#if isMyReservation($storedUser, rsv) || adminView($storedUser, viewOnly)}
			<InputLabel label="Target Depth" forInput="formMaxDepth">
				<input
					disabled={viewOnly ||
						(restrictModify && (resTypeModDisabled(rsv) || resType != ReservationType.autonomous))}
					type="number"
					id="formMaxDepth"
					class="w-[100px] valid:border-gray-500 required:border-red-500"
					min={minMax[resType].min}
					max={minMax[resType].max}
					bind:value={maxDepth}
					on:input={checkSubmit}
					name="maxDepth"
					required={maxDepth == undefined}
				/>
				<div class="flex-1 text-sm dark:text-white text-left pl-2">meters</div>
			</InputLabel>
		{/if}
		{#if resType === 'course'}
			<InputLabel label="# Students" forInput="formNumStudents">
				<select id="formNumStudents" disabled={viewOnly} name="numStudents" value={numStudents}>
					{#each [...Array(restrictModify ? numStudents : 4).keys()] as n (n)}
						<option value={n + 1}>{n + 1}</option>
					{/each}
				</select>
			</InputLabel>
		{/if}

		{#if resType === 'competitionSetupCBS' || resType === 'proSafety'}
			<InputLabel label="Discipline" forInput="formDiscipline">
				<select
					id="formDiscipline"
					disabled={viewOnly}
					name="discipline"
					bind:value={discipline}
					required
				>
					<option value="FIM">FIM</option>
					<option value="CNF">CNF</option>
					<option value="CWT">CWT</option>
					<option value="CWTB">CWTB</option>
				</select>
			</InputLabel>
			<InputLabel label="Dive Time" forInput="formDiveTime">
				<input
					disabled={viewOnly || (restrictModify && resTypeModDisabled(rsv))}
					id="formDiveTime"
					class="w-[100px] text-white"
					bind:value={diveTime}
					on:input={checkSubmit}
					name="diveTime"
					type="text"
					pattern="[1-9]?[0-9]:[0-9][0-9]"
					placeholder="m:ss"
					required
				/>
				<div class="flex-1 text-sm dark:text-white text-left pl-2">minutes:seconds ie ( 4:30 )</div>
			</InputLabel>
		{/if}

		{#if resType === 'autonomous'}
			<InputLabel label="Auto-adjust depth" forInput="formAllowAutoAdjust">
				{#if disabled}
					<input type="hidden" name="allowAutoAdjust" value={allowAutoAdjust ? 'on' : 'off'} />
				{/if}
				<input
					type="checkbox"
					id="formAllowAutoAdjust"
					name="allowAutoAdjust"
					bind:checked={allowAutoAdjust}
					{disabled}
				/>
				<label for="formAllowAutoAdjust" class="dark:text-white"
					>Use the closest depth if no similar buddy is available.</label
				>
			</InputLabel>
		{/if}
	</svelte:fragment>

	<div class="equipment-fields" slot="categoryOptionals">
		{#if [ReservationType.autonomous, ReservationType.course].includes(resType)}
			<h3>Equipment &amp; Training</h3>
		{/if}
		{#if owTime === 'PM' && (preferAM || isAmFull)}
			<div>
				{#if disabled}
					<input type="hidden" name="preferAM" value={preferAM ? 'on' : 'off'} />
				{/if}
				<input type="checkbox" id="formPreferAm" name="preferAM" checked={preferAM} {disabled} />
				<label for="formPreferAm">AM session is preferred</label>
			</div>
		{/if}
		<div>
			{#if resType === ReservationType.autonomous}
				{#if disabled}
					<input type="hidden" name="pulley" value={pulley ? 'on' : 'off'} />
				{/if}
				<input type="checkbox" id="formPulley" name="pulley" checked={pulley} {disabled} />
				<label for="formPulley">Pulley</label>
			{:else if resType === ReservationType.course}
				{#if disabled}
					<input
						type="hidden"
						name="pulley"
						value={pulley == null ? null : pulley ? 'on' : 'off'}
					/>
				{/if}
				<input type="radio" id="formPulley" name="pulley" value="on" checked={pulley} {disabled} />
				<label for="formPulley">Pulley</label>
				<input
					type="radio"
					id="formNoPulley"
					name="pulley"
					value="off"
					checked={pulley == false}
					{disabled}
				/>
				<label for="formNoPulley">No pulley</label>
			{/if}
		</div>
		{#if [ReservationType.autonomous, ReservationType.course].includes(resType)}
			<div>
				{#if disabled}
					<input type="hidden" name="extraBottomWeight" value={extraBottomWeight ? 'on' : 'off'} />
				{/if}
				<input
					type="checkbox"
					id="formBottomWeight"
					name="extraBottomWeight"
					checked={extraBottomWeight}
					{disabled}
				/>
				<label for="formBottomWeight">Deep FIM Training</label>
			</div>
			<div>
				{#if disabled}
					<input type="hidden" name="bottomPlate" value={bottomPlate ? 'on' : 'off'} />
				{/if}
				<input
					type="checkbox"
					id="formBottomPlate"
					name="bottomPlate"
					checked={bottomPlate}
					{disabled}
				/>
				<label for="formBottomPlate">Bottom Plate</label>
			</div>
			<div>
				{#if disabled}
					<input type="hidden" name="largeBuoy" value={largeBuoy ? 'on' : 'off'} />
				{/if}
				<input type="checkbox" id="formLargeBuoy" name="largeBuoy" checked={largeBuoy} {disabled} />
				<label for="formLargeBuoy">Large Buoy</label>
			</div>
		{/if}
	</div>
</ResFormGeneric>
