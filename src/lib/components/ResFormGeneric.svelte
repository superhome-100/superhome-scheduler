<script lang="ts">
	import type { BuddyData, OWTimeT, ReservationCategoryT, ReservationEx } from '$types';
	import { ReservationStatus, ReservationCategory } from '$types';
	import { canSubmit } from '$lib/stores';
	import {
		storedUsers,
		storedUser as user,
		storedSettings,
		storedUser,
		storedDayReservations_param
	} from '$lib/client/stores';
	import { minValidDateStr, maxValidDateStr } from '$lib/reservationTimes';
	import { adminView, displayStatus, isMyReservation, isOpenForBooking } from '$lib/utils';
	import BuddyMatch from '$lib/components/BuddyMatch.svelte';
	import { getContext } from 'svelte';
	const { close } = getContext<{ close: () => void }>('simple-modal');
	import PlusIcon from '$lib/components/PlusIcon.svelte';
	import DeleteIcon from '$lib/components/DeleteIcon.svelte';
	import ExclamationCircle from '$lib/components/ExclamationCircle.svelte';
	import InputLabel from './tiny_components/InputLabel.svelte';
	import { bookingClock } from '$lib/client/clock';

	export let rsv: ReservationEx | null;
	export let dayStr: string;
	export let category: ReservationCategoryT;
	export let owTime: OWTimeT | null = null;
	export let viewOnly = false;
	export let showBuddyFields = true;
	export let restrictModify = false;
	export let error = '';
	export let extendDisabled = false;

	// Only choose a default on open. Never silently move a filled request at cutoff.
	const initialMin = minValidDateStr($storedSettings, category);
	let dayStrInput = rsv ? rsv.date : dayStr < initialMin ? initialMin : dayStr;
	$: earliest = minValidDateStr($storedSettings, category, $bookingClock);
	$: latest = maxValidDateStr($storedSettings, $bookingClock);
	$: keepOriginal = rsv != null && dayStrInput === rsv.date;
	$: outOfRange = !keepOriginal && (!dayStrInput || dayStrInput < earliest || dayStrInput > latest);
	$: if (dayStrInput) {
		storedDayReservations_param.set({ day: dayStrInput });
		dayStr = dayStrInput;
	}

	$: disabled = viewOnly || restrictModify;

	let status: ReservationStatus = (rsv?.status as ReservationStatus) || ReservationStatus.pending;
	let comments = rsv?.comments || '';

	$: maxBuddies =
		category === ReservationCategory.openwater ? 3 : category === ReservationCategory.pool ? 1 : 0; //category === ReservationCategory.classroom

	const initBF = (): BuddyData[] => {
		let buddyFields: BuddyData[] = [];
		if (rsv != null) {
			for (let i = 0; i < rsv.buddies_json.length; i++) {
				const buddy = rsv.buddies_json[i];
				buddyFields.push({
					name: buddy.nickname,
					userId: buddy.id,
					id: i,
					matches: []
				});
			}
		}
		return buddyFields;
	};

	let buddyFields = initBF();

	$: {
		for (let i = 0; i < buddyFields.length; ++i) {
			const bf = buddyFields[i];
			if (bf.userId) {
				const u = $storedUsers[bf.userId];
				if (u) {
					bf.name = u.nickname;
				}
			}
		}
		buddyFields = [...buddyFields];
	}

	let currentBF = { name: '', matches: [], userId: null } as BuddyData;

	const addBuddyField = () => {
		buddyFields = [...buddyFields, { userId: null, name: '', matches: [], id: buddyFields.length }];
	};

	const removeBuddyField = (bf: BuddyData) => {
		for (let i = 0; i < buddyFields.length; i++) {
			if (bf.id === buddyFields[i].id) {
				buddyFields.splice(i, 1);
				for (let i = 0; i < buddyFields.length; i++) {
					buddyFields[i].id = i;
				}
				buddyFields = [...buddyFields];
				break;
			}
		}
	};

	function matchUser() {
		hiLiteIndex = 0;
		let currentBuddies = buddyFields.filter((bf) => bf.id != currentBF.id).map((bf) => bf.name);
		currentBF.matches = [];
		if (currentBF.name.length > 0) {
			let buddyName = currentBF.name.toLowerCase();
			for (let id in $storedUsers) {
				let record = $storedUsers[id];
				if (
					record.status !== 'disabled' &&
					record.id !== $user?.id &&
					!currentBuddies.includes(record.nickname)
				) {
					let nameFrag = record.nickname.slice(0, buddyName.length).toLowerCase();
					if (buddyName === nameFrag) {
						currentBF.matches.push(record);
					}
				}
			}
		}
		if (currentBF.matches.length == 0 && currentBF.name.length > 0) {
			//don't allow user to type an unknown user name
			currentBF.name = currentBF.name.slice(0, currentBF.name.length - 1);
			matchUser();
		} else {
			buddyFields = [...buddyFields];
		}
	}

	const focus = (el: HTMLElement) => (rsv == null ? el.focus() : null);

	$: if (!currentBF.name) {
		currentBF.matches = [];
		hiLiteIndex = 0;
	}

	const setInputVal = (match: any) => {
		currentBF.name = match.nickname;
		currentBF.userId = match.id;
		currentBF.matches = [];
		buddyFields = [...buddyFields];
		hiLiteIndex = 0;
		// @ts-expect-error - sveltekit doesn't like this
		document.querySelector('#buddy' + currentBF.id + '-input').focus();
	};

	let hiLiteIndex = 0;

	const navigateList = (e: any) => {
		if (currentBF?.matches && currentBF?.matches.length > 0) {
			if (e.key === 'ArrowDown' && hiLiteIndex <= currentBF.matches.length - 1) {
				if (hiLiteIndex === null) hiLiteIndex = 0;
				else hiLiteIndex += 1;
			} else if (e.key === 'ArrowUp' && hiLiteIndex !== null) {
				if (hiLiteIndex === 0) hiLiteIndex = currentBF.matches.length - 1;
				else hiLiteIndex -= 1;
			} else if (e.key === 'Enter') {
				e.preventDefault();
				setInputVal(currentBF.matches[hiLiteIndex]);
			} else {
				return;
			}
		}
	};

	const autocompUlStyle =
		'relative ml-2 top-0 border border-solid border-bg-gray-300 ' + 'rounded text-sm';

	const onRemoveBuddy = (bf: BuddyData) => {
		if (!rsv) {
			removeBuddyField(bf);
		} else if (
			window.confirm(
				"this action will delete this user's reservation after you press update, please confirm:"
			)
		) {
			removeBuddyField(bf);
		}
	};

	$: isOpen = isOpenForBooking($storedSettings, dayStr, category, owTime);
</script>

<svelte:window on:keydown={navigateList} />

<div class="row w-full">
	<ul class="booking-fields">
		{#if viewOnly}
			<InputLabel forInput="formStatus" label="Status">
				<input type="hidden" name="status" value={status} />
				<div class="status-label bg-status-{rsv?.status}">
					{displayStatus(rsv?.status).toUpperCase()}
				</div>
			</InputLabel>
		{/if}
		<InputLabel forInput="formDate" label="Date">
			<input type="hidden" name="date" value={dayStrInput} />
			<input
				type="date"
				name="date"
				id="formDate"
				class="w-full"
				min={keepOriginal && dayStrInput < earliest ? dayStrInput : earliest}
				max={keepOriginal && dayStrInput > latest ? dayStrInput : latest}
				required
				bind:value={dayStrInput}
				{disabled}
			/>
			{#if outOfRange && !disabled}
				<div role="alert">
					{#if earliest > latest}
						No dates are currently available.
					{:else}
						Choose a date from {earliest} to {latest} (Philippine time).
					{/if}
				</div>
			{/if}
		</InputLabel>
		<slot name="sessionTime" />
		<InputLabel forInput="formCategory" label="Category">
			<input type="hidden" name="category" value={category} />
			<select
				class="w-full"
				name="category"
				id="formCategory"
				bind:value={category}
				disabled={disabled || rsv != null}
			>
				<option value={ReservationCategory.pool}>Pool</option>
				<option value={ReservationCategory.openwater}>Open Water</option>
				<option value={ReservationCategory.classroom}>Classroom</option>
			</select>
		</InputLabel>
		<slot name="inputExtension" />
		{#if showBuddyFields}
			<InputLabel forInput="forBuddies" label="Buddies">
				<div class="flex flex-col w-full px-1">
					<ul class="flex flex-col">
						{#each buddyFields as bf (bf.id)}
							<input type="hidden" value={bf.userId} name="buddy{bf.id}_id" />
							<div class="relative table">
								<div class="flex">
									<input
										id={'buddy' + bf.id + '-input'}
										type="text"
										class="w-[90%]"
										autocomplete="off"
										name="buddy{bf.id}"
										bind:value={bf.name}
										on:input={matchUser}
										on:focus={() => (currentBF = bf)}
										use:focus
										{disabled}
										tabindex="2"
									/>
									{#if !viewOnly}
										<button
											class="dark:text-white p-0"
											style="vertical-align:inherit"
											type="button"
											on:click={() => onRemoveBuddy(bf)}
											{disabled}
										>
											<DeleteIcon svgStyle="h-6 w-6" />
										</button>
									{/if}
								</div>
							</div>
							{#if bf?.matches && bf?.matches?.length > 0}
								<ul class={autocompUlStyle}>
									{#each bf.matches as m, i (i)}
										<BuddyMatch
											itemLabel={m.nickname}
											highlighted={i === hiLiteIndex}
											on:click={() => setInputVal(m)}
										/>
									{/each}
								</ul>
							{/if}
						{/each}
					</ul>
					{#if !viewOnly}
						<button
							class="add-buddy"
							type="button"
							on:click={addBuddyField}
							disabled={disabled || buddyFields.length == maxBuddies}
						>
							<PlusIcon svgClass="h-5 w-5" /> Add Buddy
						</button>
					{/if}
				</div>
			</InputLabel>
		{/if}
		{#if isMyReservation($storedUser, rsv) || adminView($storedUser, viewOnly)}
			<InputLabel forInput="formComments" label="Comment">
				<textarea
					id="formComments"
					placeholder="Add a comment…"
					name="comments"
					class="w-full mb-4"
					bind:value={comments}
					tabindex="4"
					{disabled}
				/>
			</InputLabel>
		{/if}
	</ul>
</div>
<slot name="categoryOptionals" />

<input type="hidden" name="numBuddies" value={buddyFields.length} />

<div class:request-footer={!viewOnly && !rsv}>
	{#if error}
		<div
			class="my-2 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative w-fit left-1/2 -translate-x-2/4"
			role="alert"
		>
			<span class="block sm:inline"><ExclamationCircle />{error}</span>
		</div>
	{/if}
	<div class="form-actions">
		{#if !viewOnly && !rsv}<button type="button" on:click={() => close()}>Cancel</button>{/if}
		{#if isOpen}
			<button
				type="submit"
				class="mist-primary"
				tabindex="6"
				disabled={!$canSubmit || extendDisabled || outOfRange}
				hidden={viewOnly}
			>
				{#if rsv}
					Update
				{:else}
					Submit Request
				{/if}
			</button>
		{:else}
			🔒 Closed
		{/if}
	</div>
</div>
