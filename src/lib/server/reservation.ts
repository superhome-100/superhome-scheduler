import type {
	AppFormData,
	Reservation,
	Reservation_Attributes,
	ReservationCategoryT,
	ReservationCreationFormUnpacked,
	ReservationModifyingFormUnpacked,
	Submission,
	SupabaseClient,
	User
} from '$types';
import type { Tables, TablesInsert, TablesUpdate } from '$lib/supabase.types';
import { ReservationCategory, ReservationStatus, ReservationType, OWTime } from '$types';
import { dayjs, timeStrToMin, getYYYYMMDD } from '$lib/datetimeUtils';
import { getTimeOverlapSupabaseFilter } from '$utils/reservation-queries';
import { type SettingsManager } from '../settings';
import { getDaySettings, type DaySettings } from '$lib/dateSettings';
import {
	getStartTime,
	throwIfNoSpaceAvailable,
	throwIfOverlappingReservation,
	throwIfPastUpdateTime,
	throwIfUserIsDisabled,
	ValidationError
} from '$utils/validation';
import { beforeCancelCutoff, beforeResCutoff, maxValidDateStr, minutesUntilStart } from '$lib/reservationTimes';

import _ from 'lodash';
import Papa from 'papaparse';
import { supabaseServiceRole } from './supabase';
import { pushNotificationService } from './push';
import {
	isAutoPlatformAvailableOnThisDate,
	isAutoPlatformCbsAvailableOnThisDate,
	isCbsAvailableOnThisDate
} from '$lib/utils';


export async function getReservationsCsv() {
	// download all rsvs from the 1st day of the previous month
	const dateStr = dayjs.utc(getYYYYMMDD())
		.subtract(1, 'month')
		.startOf('month')
		.locale('en-US')
		.format('YYYY-MM-DD');
	const { data: records } = await supabaseServiceRole
		.from('Reservations')
		.select('*, Users!left(name, nickname)')
		.gte('date', dateStr)
		.throwOnError();

	// conveniences for the admins:
	//  set numStudents = 1 for autonomous bookings
	//  set owTime for pool/classroom based on whether startTime is in AM or PM
	const recordsEx = records.map((rsv) => {
		let numStudents = rsv.numStudents;
		if (rsv.resType === ReservationType.autonomous
			|| rsv.resType === ReservationType.autonomousPlatform
			|| rsv.resType === ReservationType.autonomousPlatformCBS
			|| rsv.resType === ReservationType.competitionSetupCBS
			|| rsv.resType === ReservationType.proSafety
		) {
			numStudents = 1;
		}
		let owTime = rsv.owTime;
		if (rsv.category != ReservationCategory.openwater) {
			if (timeStrToMin(rsv.startTime) < 720) {
				owTime = OWTime.AM;
			} else {
				owTime = OWTime.PM;
			}
		}
		return { ...rsv, owTime, numStudents };
	});

	const csv = Papa.unparse(
		recordsEx.map((ent) => {
			return {
				..._.omit(ent, ['Users']),
				name: ent.Users.name ?? '<missing>',
				nickname: ent.Users.nickname ?? '<missing>',
			};
		})
	);
	return await csv.toString();
}

const throwIfNull = (rsv: Tables<'Reservations'>, field: keyof Tables<'Reservations'>) => {
	if (rsv[field] == null) {
		throw new Error(`invalid null value for ${field} in reservation ${rsv.id}`);
	}
};

// sanity check that the reservation record coming from xata is valid:
//     assert that enum types have valid values,
//     and that fields that shouldn't be null are not null
function throwIfReservationIsInvalid(
	rsv: Tables<'Reservations'>
): asserts rsv is Tables<'Reservations'> {
	if (rsv == null) throw new Error('null reservation');
	if (!Object.keys(ReservationCategory).includes(rsv.category!)) {
		throw new Error(`invalid reservation category "${rsv.category}" for ${rsv.id}`);
	} else {
		if (rsv.category == ReservationCategory.openwater) {
			if (!Object.keys(OWTime).includes(rsv.owTime!)) {
				throw new Error(`invalid owTime "${rsv.owTime}" for ${rsv.id}`);
			}
			throwIfNull(rsv, 'maxDepth');
			throwIfNull(rsv, 'buoy');
		} else {
			throwIfNull(rsv, 'startTime');
			throwIfNull(rsv, 'endTime');
		}
	}
	if (!Object.keys(ReservationType).includes(rsv.resType!)) {
		throw new Error(`invalid reservation type "${rsv.resType}" for ${rsv.id}`);
	} else {
		if (rsv.resType == ReservationType.course) {
			throwIfNull(rsv, 'numStudents');
		}
	}
	if (!Object.keys(ReservationStatus).includes(rsv.status!)) {
		throw new Error(`invalid reservation status "${rsv.status}" for ${rsv.id}`);
	}
	throwIfNull(rsv, 'user');
}

/**
 * This function only does some sanity check but does not change the structure anymore
 */
function throwIfReservationsAreInvalid(
	rawRsvs: Tables<'Reservations'>[]
): asserts rawRsvs is Tables<'Reservations'>[] {
	// make sure it's safe to cast to the Reservation type
	rawRsvs.forEach((rsv) => throwIfReservationIsInvalid(rsv));
}

export async function getReservationsSince(minDateStr: string) {
	//note: we include rejected and canceled rsvs here so that:
	//  - [rejected rsvs]: users can see which of their rsvs have been rejected
	//  in MyReservations page
	//  - [canceled rsvs]: when app state is refreshed, clients can detect when other
	//  users have canceled an rsv and remove it from their cache
	const { data: rawRsvs } = await supabaseServiceRole
		.from('Reservations')
		.select('*')
		.gte('date', minDateStr)
		.order('date', { ascending: true })
		.throwOnError();
	throwIfReservationsAreInvalid(rawRsvs);
	return rawRsvs;
}

function categoryIsBookable(
	settings: SettingsManager,
	sub: TablesUpdate<'Reservations'>
): boolean {
	let isBookable = false;
	if (!sub.date) throw Error('categoryIsBookable missing date');

	switch (sub.category) {
		case ReservationCategory.pool:
			isBookable = settings.getPoolBookable(sub.date);
			break;
		case ReservationCategory.openwater:
			if (sub.owTime == OWTime.AM) {
				isBookable = settings.getOpenwaterAmBookable(sub.date);
			} else {
				isBookable = settings.getOpenwaterPmBookable(sub.date);
			}
			break;
		case ReservationCategory.classroom:
			isBookable = settings.getClassroomBookable(sub.date);
			break;
	}

	return isBookable;
}

async function getOverlappingReservations(settings: SettingsManager, sub: Submission): Promise<Reservation[]> {
	const orFilter = getTimeOverlapSupabaseFilter(settings, sub)
	const { data } = await supabaseServiceRole
		.from('Reservations')
		.select('*')
		.eq('date', sub.date)
		.in('status', [ReservationStatus.pending, ReservationStatus.confirmed])
		.or(orFilter)
		.throwOnError();
	throwIfReservationsAreInvalid(data)
	return data as Reservation[];
}

async function getUserOverlappingReservations(settings: SettingsManager, sub: Reservation, userIds: string[]) {
	let overlapping = await getOverlappingReservations(settings, sub);
	return overlapping.filter((rsv) => userIds.includes(rsv.user));
}

function validatePlatformSchedule(settings: SettingsManager, type: string | null | undefined, date: string) {
	if (type === ReservationType.competitionSetupCBS && !isCbsAvailableOnThisDate(settings, date)) {
		throw new ValidationError('Competition setup training is not available on this day');
	}
	if (type === ReservationType.autonomousPlatform && !isAutoPlatformAvailableOnThisDate(settings, date)) {
		throw new ValidationError('Autonomous on Platform is not available on this day');
	}
	if (type === ReservationType.autonomousPlatformCBS && !isAutoPlatformCbsAvailableOnThisDate(settings, date)) {
		throw new ValidationError('Autonomous on Platform+CBS is not available on this day');
	}
}

function checkBookingHorizon(settings: SettingsManager, date: string) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || getYYYYMMDD(date) !== date) {
		throw new ValidationError('Please choose a valid reservation date.');
	}
	const latest = maxValidDateStr(settings);
	if (date > latest) {
		throw new ValidationError(`Please choose a reservation date on or before ${latest}.`);
	}
}

async function throwIfSubmissionIsInvalid(settings: SettingsManager, sub: Submission) {
	if (!settings.getOpenForBusiness(sub.date)) {
		throw new ValidationError('We are closed on this date; please choose a different date');
	}

	if (!categoryIsBookable(settings, sub)) {
		throw new ValidationError(
			`The ${sub.category} is not bookable on this date; please choose a different date`
		);
	}

	let userIds = [sub.user, ...(sub.buddies ?? [])];

	await throwIfUserIsDisabled(userIds);

	if (
		!beforeResCutoff(
			settings,
			sub.date,
			getStartTime(settings, sub),
			sub.category as ReservationCategory
		)
	) {
		throw new ValidationError(
			'The submission window for this reservation date/time has expired. Please choose a later date.'
		);
	}

	let allOverlappingRsvs = await getOverlappingReservations(settings, sub);

	let userOverlappingRsvs = allOverlappingRsvs.filter((rsv) => userIds.includes(rsv.user));
	if (userOverlappingRsvs.length > 0) {
		throw new ValidationError(
			'You or one of your buddies has a pre-existing reservation at this time'
		);
	}

	if (
		[ReservationType.autonomousPlatformCBS, ReservationType.autonomousPlatform].includes(
			sub.resType as ReservationType
		)
	) {
		// ITS NOW AVAILABLE
		// if (competitionSetupDays.includes(day)) {
		// 	throw new ValidationError('This training type is not available during Tuesdays and Fridays');
		// }
		if (sub.buddies.length < 2) {
			throw new ValidationError(`Booking this training type requires a minimum of 2 buddies.`);
		}
	}

	validatePlatformSchedule(settings, sub.resType, sub.date);
	await throwIfNoSpaceAvailable(settings, sub, allOverlappingRsvs);
}

function createBuddyEntriesForSubmit(sub: Submission) {
	let entries = [sub];
	if ((sub.buddies ?? []).length > 0) {
		let { user, buddies, ...common } = sub;
		for (let id of buddies ?? []) {
			let bg = [user, ...(buddies ?? []).filter((bid: string) => bid != id)];
			entries.push({ ...common, user: id, buddies: bg, owner: false });
		}
	}
	return entries;
}

const getBuoy = (resType: ReservationType) => {
	switch (resType) {
		case ReservationType.cbs:
		case ReservationType.competitionSetupCBS:
		case ReservationType.autonomousPlatformCBS:
			return 'CBS';
		case ReservationType.proSafety:
			return 'PRO_SAFETY';
		default:
			return 'auto';
	}
};

function unpackSubmitForm(
	user_id: string,
	formData: AppFormData,
	settings: SettingsManager
): ReservationCreationFormUnpacked & { owTime: string } {
	const category =
		ReservationCategory[formData.get('category') as keyof typeof ReservationCategory];
	const status =
		category == ReservationCategory.openwater
			? ReservationStatus.pending
			: ReservationStatus.confirmed;
	const resType = ReservationType[formData.get('resType') as keyof typeof ReservationType];
	const buoy = getBuoy(resType);
	const date = formData.get('date');
	const owTime = OWTime[formData.get('owTime') as keyof typeof OWTime];
	let startTime = formData.get('startTime');
	let endTime = formData.get('endTime');
	if (category === ReservationCategory.openwater) {
		if (owTime === OWTime.AM) {
			startTime = settings.getOpenwaterAmStartTime(date);
			endTime = settings.getOpenwaterAmEndTime(date);
		} else if (owTime === OWTime.PM) {
			startTime = settings.getOpenwaterPmStartTime(date);
			endTime = settings.getOpenwaterPmEndTime(date);
		} else {
			throw Error(`Unexpected OW time ${owTime}`);
		}
	}

	const attributes: Reservation_Attributes = {};
	attributes.preferAM = formData.has('preferAM') ? formData.get('preferAM') === 'on' : undefined;
	attributes.discipline = formData.has('discipline') ? formData.get('discipline') : undefined;
	attributes.diveTime = formData.has('diveTime') ? formData.get('diveTime') : undefined;

	return {
		user: user_id,
		date,
		category,
		resType,
		buddies: JSON.parse(formData.get('buddies')),
		comments: formData.get('comments') || null,
		numStudents: JSON.parse(formData.get('numStudents')),
		startTime,
		endTime,
		owTime,
		maxDepth: JSON.parse(formData.get('maxDepth')),
		pulley: formData.has('pulley') ? formData.get('pulley') == 'on' : null,
		extraBottomWeight: formData.get('extraBottomWeight') == 'on',
		bottomPlate: formData.get('bottomPlate') == 'on',
		largeBuoy: formData.get('largeBuoy') == 'on',
		O2OnBuoy: formData.get('O2OnBuoy') == 'on',
		shortSession: formData.get('shortSession') == 'on',
		owner: true,
		status,
		buoy,
		lanes: ['auto'],
		allowAutoAdjust: ['on', 'true'].includes(formData.get('allowAutoAdjust')),
		attributes
	};
}

export async function submitReservation(
	actor: User,
	formData: AppFormData,
	settings: SettingsManager
) {
	checkBookingHorizon(settings, formData.get('date'));
	const sub = unpackSubmitForm(actor.id, formData, settings);
	await throwIfSubmissionIsInvalid(settings, sub);
	await checkEventFull(sub.date, sub.owTime);

	const entries = createBuddyEntriesForSubmit(sub);
	const { data } = await supabaseServiceRole
		.from('Reservations')
		.insert(entries)
		.select("*")
		.throwOnError();

	await pushNotificationService.sendReservationCreated(settings, actor, data);
}

async function throwIfUpdateIsInvalid(
	settings: SettingsManager,
	sub: ReservationModifyingFormUnpacked,
	orig: Tables<'Reservations'>,
	ignore: string[],
	daySettings: DaySettings
) {
	if (!settings.getOpenForBusiness(sub.date)) {
		throw new ValidationError('We are closed on this date; please choose a different date');
	}

	if (!categoryIsBookable(settings, sub)) {
		throw new ValidationError(
			`The ${sub.category} is not bookable on this date; please choose a different date`
		);
	}

	if (sub.date !== orig.date || sub.resType !== orig.resType) {
		validatePlatformSchedule(settings, sub.resType, sub.date);
	}

	throwIfPastUpdateTime(settings, orig, sub);

	let allOverlappingRsvs = await getOverlappingReservations(settings, sub);

	// check that the submitter and associated buddies do not have existing
	// reservations that will overlap with the updated reservation
	let userIds = [sub.user, ...(sub.buddies ?? [])];
	throwIfOverlappingReservation(orig, allOverlappingRsvs, userIds);

	// check if course and type ow, retrieve if day is ow am is full
	if (sub.resType === ReservationType.course && sub.category === ReservationCategory.openwater) {
		if (((daySettings.ow_am_full && sub.owTime === OWTime.AM) || (daySettings.ow_pm_full && sub.owTime === OWTime.PM))
			&& (sub.numStudents ?? 0) > (orig.numStudents ?? 0)
		) {
			throw new ValidationError(
				`The ${sub.owTime} open water session is full for this date cannot increase the number of students.`
			);
		}
	}

	await throwIfNoSpaceAvailable(settings, sub, allOverlappingRsvs, ignore);
}

async function createBuddyEntriesForUpdate(
	settings: SettingsManager,
	sub: ReservationModifyingFormUnpacked,
	orig: Reservation
): Promise<{
	modify: TablesUpdate<'Reservations'>[];
	create: TablesInsert<'Reservations'>[];
	cancel: string[];
}> {
	// create set of all buddies, including the original group and the updated group
	const buddySet = new Set([...sub.buddies, ...orig.buddies]);

	const modify: TablesUpdate<'Reservations'>[] = [sub];
	const create: TablesInsert<'Reservations'>[] = [];
	const cancel: string[] = [];

	if (buddySet.size > 0) {
		let rsvIdByUserId: { [key: string]: string } = {};
		let {
			// eslint-disable-next-line @typescript-eslint/no-unused-vars
			id,
			user,
			buddies,
			// eslint-disable-next-line @typescript-eslint/no-unused-vars
			status,
			...common
		} = sub;

		if (orig.buddies.length > 0) {
			let buddyRsvs = await getUserOverlappingReservations(settings, orig, orig.buddies);
			rsvIdByUserId = buddyRsvs.reduce((obj: typeof rsvIdByUserId, rsv: Reservation) => {
				obj[rsv.user!] = rsv.id!;
				return obj;
			}, {});
		}

		const getBuddyField = (myId: string): string[] => [
			user!,
			...buddies.filter((bId: string) => bId != myId)
		];
		for (let bId of buddySet) {
			if (buddies.includes(bId) && orig.buddies.includes(bId)) {
				// modify
				let entry: TablesUpdate<'Reservations'> = {
					...common,
					id: rsvIdByUserId[bId],
					user: bId,
					buddies: getBuddyField(bId),
					owner: false
				};
				modify.push(entry);
			} else if (buddies.includes(bId)) {
				// create
				let entry: TablesInsert<'Reservations'> = {
					...common,
					user: bId,
					buddies: getBuddyField(bId),
					owner: false
				};
				create.push(entry);
			} else {
				// cancel
				cancel.push(rsvIdByUserId[bId]!);
			}
		}
	}

	return { modify, create, cancel };
}

async function unpackModifyForm(
	settings: SettingsManager,
	formData: AppFormData,
	orig: Reservation
): Promise<ReservationModifyingFormUnpacked> {
	const date = formData.get('date');
	const status =
		orig.category == ReservationCategory.openwater
			? ReservationStatus.pending
			: ReservationStatus.confirmed;
	const brc = beforeResCutoff(
		settings,
		orig.date,
		getStartTime(settings, orig),
		orig.category as ReservationCategory
	);
	const resType = formData.has('resType')
		? ReservationType[formData.get('resType') as keyof typeof ReservationType]
		: orig.resType;
	const buoy = getBuoy(resType as ReservationType);
	const owTime = formData.has('owTime')
		? OWTime[formData.get('owTime') as keyof typeof OWTime]
		: orig.owTime
	let startTime = formData.has('startTime') ? formData.get('startTime') : orig.startTime;
	let endTime = formData.has('endTime') ? formData.get('endTime') : orig.endTime;
	if (orig.category === ReservationCategory.openwater) {
		if (owTime === OWTime.AM) {
			startTime = settings.getOpenwaterAmStartTime(date);
			endTime = settings.getOpenwaterAmEndTime(date);
		} else if (owTime === OWTime.PM) {
			startTime = settings.getOpenwaterPmStartTime(date);
			endTime = settings.getOpenwaterPmEndTime(date);
		} else {
			throw Error(`Unexpected OW time ${owTime}`);
		}
	}

	const attributes: Reservation_Attributes = { ...(orig.attributes as object) };
	attributes.preferAM = formData.has('preferAM') ? formData.get('preferAM') === 'on' : undefined;
	attributes.discipline = formData.has('discipline') ? formData.get('discipline') : undefined;
	attributes.diveTime = formData.has('diveTime') ? formData.get('diveTime') : undefined;


	return {
		id: formData.get('id'),
		date,
		category: orig.category, //can't be changed
		startTime,
		endTime,
		owTime,
		resType,
		numStudents:
			resType === 'course'
				? (formData.has('numStudents')
					? JSON.parse(formData.get('numStudents'))
					: orig.numStudents)
				: null,
		maxDepth: formData.has('maxDepth') ? JSON.parse(formData.get('maxDepth')) : orig.maxDepth,
		comments: formData.has('comments') ? formData.get('comments') : orig.comments,
		user: orig.user, //can't change
		buddies: JSON.parse(formData.get('buddies')), //buddy updates are dealt with later
		pulley: formData.has('pulley') ? formData.get('pulley') == 'on' : null,
		extraBottomWeight: formData.get('extraBottomWeight') == 'on',
		bottomPlate: formData.get('bottomPlate') == 'on',
		largeBuoy: formData.get('largeBuoy') == 'on',
		O2OnBuoy: formData.get('O2OnBuoy') == 'on',
		shortSession: formData.get('shortSession') == 'on',
		createdAt: orig.createdAt,
		owner: true,
		status,
		lanes: brc ? ['auto'] : orig.lanes,
		buoy,
		room: brc ? 'auto' : orig.room,
		price: orig.price,
		allowAutoAdjust: ['on', 'true'].includes(formData.get('allowAutoAdjust')),
		attributes
	};
}

const checkEventFull = async (date: Date | string, owTime: string) => {
	const daySettings = await getDaySettings(supabaseServiceRole, date);
	if (owTime === OWTime.AM && daySettings.ow_am_full) {
		throw new ValidationError(
			'The morning open water session is full for this date.'
		);
	} else if (owTime === OWTime.PM && daySettings.ow_pm_full) {
		throw new ValidationError(
			'The afternoon open water session is full for this date.'
		);
	}
}

export async function modifyReservation(actor: User, formData: AppFormData, settings: SettingsManager) {
	const id = formData.get('id');
	const { data: orig } = await supabaseServiceRole
		.from('Reservations')
		.select('*')
		.eq('id', id)
		.single()
		.overrideTypes<Reservation>()
		.throwOnError();
	if (!(orig.user === actor.id || actor.privileges === 'admin'))
		throw Error(`unathorised reservation modification ${id} by ${actor.id}`);
	throwIfReservationIsInvalid(orig)
	// Keep same-date edits available if the configured horizon has since shortened.
	const requestedDate = formData.get('date');
	if (requestedDate !== orig.date) checkBookingHorizon(settings, requestedDate);
	let sub = await unpackModifyForm(settings, formData, orig);
	const daySettings = await getDaySettings(supabaseServiceRole, sub.date);

	// check if additional buddy entries need to be created
	// check also if AM open water schedule is full
	// do allow creating of buddy if am schedule is full
	let { create, modify, cancel } = await createBuddyEntriesForUpdate(settings, sub, orig);
	if ((sub.owTime === OWTime.AM && daySettings.ow_am_full) || (sub.owTime === OWTime.PM && daySettings.ow_pm_full)) {
		if (create.length > 0) {
			throw new ValidationError(
				`The ${sub.owTime} open water session is full for this date cannot add a buddy.`
			);
		}
		if (modify.length > 0 && (sub.date !== orig.date || orig.owTime !== sub.owTime)) {
			throw new ValidationError(
				`The ${sub.owTime} open water session is full for this date cannot change to that date or time.`
			);
		}
	}

	let existing = [...modify.map((rsv) => rsv.id!), ...cancel];
	await throwIfUpdateIsInvalid(settings, sub, orig, existing, daySettings);

	if (orig.buoy !== 'auto') {
		modify[0].buoy = orig.buoy;
	}
	if (sub.resType === ReservationType.course && orig.numStudents !== sub.numStudents) {
		modify[0].status = ReservationStatus.pending;
		// enable saving original status for classroom and pool
		if (ReservationCategory.openwater !== sub.category) {
			modify[0].status = orig.status;
		}
	}
	const errors: Error[] = [];
	for (const m of modify) {
		const { data, error } = await supabaseServiceRole
			.from('Reservations')
			.update(m)
			.eq("id", m.id!)
			.select('*')
			.single();
		if (error) errors.push(error);
		else await pushNotificationService.sendReservationModified(settings, actor, [data]);
	}

	if (create.length > 0) {
		let { data: createrecs, error } = await supabaseServiceRole
			.from('Reservations')
			.insert(create)
			.select('*');
		if (error) errors.push(error);
		else if (createrecs) await pushNotificationService.sendReservationCreated(settings, actor, createrecs);
	}

	if (cancel.length > 0) {
		const { data, error } = await supabaseServiceRole
			.from('Reservations')
			.update({ status: ReservationStatus.canceled })
			.select("*")
			.in("id", cancel);
		if (error) errors.push(error);
		else if (data) await pushNotificationService.sendReservationStatus(settings, actor, data);
	}

	if (errors.length > 0)
		throw Error(`Error during modifying reservation ${id} ${sub}: ${JSON.stringify(errors)}`);
}

export async function adminUpdate(supabase: SupabaseClient, actor: User, formData: AppFormData, settings: SettingsManager) {
	let rsv: Partial<Tables<'Reservations'>> = {};

	let id = formData.get('id');
	let { data: existing } = await supabase
		.from('Reservations')
		.select('*')
		.eq('id', id)
		.single()
		.throwOnError();

	if (existing === null) throw Error(`reservation ${id} does not exists (anymore?).`);

	if (existing.status !== ReservationStatus.canceled) {
		const status = formData.get('status');
		if (status && status !== existing.status)
			rsv.status = status as ReservationStatus;
	}

	const cat = formData.get('category');
	if (cat === 'pool') {
		rsv.lanes = [formData.get('lane')];
	} else if (cat === 'openwater') {
		rsv.buoy = formData.get('buoy');
	} else if (cat === 'classroom') {
		rsv.room = formData.get('room');
	}

	const { data } = await supabase
		.from('Reservations')
		.update(rsv)
		.eq("id", id)
		.select('*')
		.single()
		.throwOnError();

	if (rsv.status) // let's do not send notification for buoy assignments
		await pushNotificationService.sendReservationStatus(settings, actor, [data]);
}

async function throwIfInvalidCancellation(settings: SettingsManager, data: Tables<'Reservations'>) {
	if (!data.startTime) throw Error(`startTime is required now ${data}`); // old code was silently fail
	if (
		!beforeCancelCutoff(settings, data.date, data.startTime, data.category as ReservationCategory)
	) {
		throw new ValidationError(
			'The cancellation window for this reservation has expired; this reservation can no longer be canceled'
		);
	}
}

export async function cancelReservation(actor: User, formData: AppFormData, settings: SettingsManager) {
	let id = formData.get('id');
	let buddiesToCancel = JSON.parse(formData.get('cancelBuddies'));
	const { data: sub } = await supabaseServiceRole
		.from('Reservations')
		.select('*')
		.eq('id', id)
		.single()
		.throwOnError();
	if (!(sub.user === actor.id || actor.privileges === 'admin'))
		throw Error(`unathorised reservation cancellation ${id} by ${actor.id}`);
	throwIfReservationIsInvalid(sub);

	await throwIfInvalidCancellation(settings, sub);

	let save = sub.buddies.filter((id: string) => !buddiesToCancel.includes(id));
	let cancel = [sub.id];
	const errors: { id: string; error: Error }[] = [];

	if (sub.buddies.length > 0) {
		let existing = await getUserOverlappingReservations(settings, sub, sub.buddies);
		let modify = existing
			.filter((rsv) => save.includes(rsv.user))
			.map((rsv) => {
				let buddies = save.filter((id: string) => id != rsv.user);
				return { ...rsv, buddies };
			});
		if (modify.length > 0) {
			if (modify.reduce((b, rsv) => b || rsv.owner, false) == false) {
				// make sure one of the existing rsvs is the owner
				// doesn't matter which, as long as there is exactly
				// one owner
				modify[0].owner = true;
			}
			const modrecs: Tables<'Reservations'>[] = [];
			for (const m of modify) {
				const { data, error } = await supabaseServiceRole
					.from('Reservations')
					.update(m)
					.eq('id', m.id)
					.select('*')
					.single();
				if (error) errors.push({ id: m.id, error });
				else modrecs.push(data);
			}
			await pushNotificationService.sendReservationModified(settings, actor, modrecs);
		}

		cancel = cancel.concat(existing.filter((rsv) => !save.includes(rsv.user)).map((rsv) => rsv.id));
	}
	let status = ReservationStatus.canceled;
	if (sub.owTime) {
		const reservationLateCancelPenalty1OffsetMins = settings.get('reservationLateCancelPenalty1OffsetMins', sub.date);
		const minutesUntilEvent = minutesUntilStart(sub.date, sub.startTime);
		if (minutesUntilEvent < reservationLateCancelPenalty1OffsetMins) {
			const ds = await getDaySettings(supabaseServiceRole, sub.date)
			if ((sub.owTime === OWTime.AM && ds.ow_am_full) || (sub.owTime === OWTime.PM && ds.ow_pm_full)) {
				status = ReservationStatus.canceled_with_fee;
			}
		}
	}
	{
		const { data, error } = await supabaseServiceRole
			.from('Reservations')
			.update({ status })
			.select('*')
			.in('id', cancel)
			.throwOnError();
		if (error) errors.push({ id, error });
		else if (data) await pushNotificationService.sendReservationStatus(settings, actor, data);
	}
	if (errors.length)
		throw Error(`Error during cancelling reservations: ${JSON.stringify(errors)}`);
}

export async function approveAllPendingReservations(supabase: SupabaseClient, actor: User, category: ReservationCategoryT, date: string, settings: SettingsManager) {
	console.info('Approving all pending reservations for', category, date);
	const { data } = await supabase
		.from('Reservations')
		.update({ status: ReservationStatus.confirmed })
		.select('*')
		.eq('date', date)
		.eq('category', category)
		.eq('status', ReservationStatus.pending)
		.throwOnError();

	await pushNotificationService.sendReservationStatus(settings, actor, data)
}
