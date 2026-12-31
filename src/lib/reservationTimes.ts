import type { SettingsManager } from '$lib/settings';
import { ReservationCategory, type ReservationCategoryT } from '$types';
import type { Dayjs } from 'dayjs';
import * as dtu from './datetimeUtils';

export const minPoolStart = (stns: SettingsManager, date: string): number =>
	dtu.timeStrToMin(stns.getMinPoolStartTime(date));
export const maxPoolEnd = (stns: SettingsManager, date: string): number =>
	dtu.timeStrToMin(stns.getMaxPoolEndTime(date));
export const minClassroomStart = (stns: SettingsManager, date: string): number =>
	dtu.timeStrToMin(stns.getMinClassroomStartTime(date));
export const maxClassroomEnd = (stns: SettingsManager, date: string): number =>
	dtu.timeStrToMin(stns.getMaxClassroomEndTime(date));
export const resCutoff = (stns: SettingsManager, date: string): number =>
	dtu.timeStrToMin(stns.getReservationCutOffTime(date));
export const openwaterResCutoffDayjs = (stns: SettingsManager, date: string): Dayjs => {
	// The setting belongs to the dive date. Its cutoff is on the prior business day.
	return dtu.fromPanglaoDateTimeStringToDayJs(
		dtu.addCalendarDays(date, -1),
		dtu.completeHHMM(stns.getReservationCutOffTime(date))
	);
};

export const inc = (stns: SettingsManager, date: string): number =>
	dtu.timeStrToMin(stns.getReservationIncrement(date));

export function beforeResCutoff(
	stns: SettingsManager,
	dateStr: string,
	startTime: string,
	category: ReservationCategoryT,
	now = Date.now()
): boolean {
	const cutoff = category === ReservationCategory.openwater
		? openwaterResCutoffDayjs(stns, dateStr)
		: dtu.fromPanglaoDateTimeStringToDayJs(dateStr, startTime);
	return now < cutoff.valueOf();
}

// Keep the existing whole-minute rule, independently of the host's DST offset.
export function minutesUntilStart(date: string, time: string, now = Date.now()) {
	const start = dtu.fromPanglaoDateTimeStringToDayJs(date, time);
	return Math.trunc((start.valueOf() - now) / 60_000);
}

export function beforeCancelCutoff(
	stns: SettingsManager,
	dateStr: string,
	startTime: string,
	category: ReservationCategoryT,
	now = Date.now()
): boolean {
	const diffInMin = minutesUntilStart(dateStr, startTime, now);
	if (
		[ReservationCategory.pool, ReservationCategory.classroom].includes(
			category as ReservationCategory
		)
	) {
		return diffInMin > 60; // Keep 1 hour cutoff for modifications
	} else {
		return diffInMin > dtu.timeStrToMin(stns.getCancelationCutOffTime(dateStr));
	}
}

const minStart = (stns: SettingsManager, dateStr: string, cat: ReservationCategoryT) =>
	cat === ReservationCategory.pool ? minPoolStart(stns, dateStr) : minClassroomStart(stns, dateStr);
const maxEnd = (stns: SettingsManager, dateStr: string, cat: ReservationCategoryT) =>
	cat === ReservationCategory.pool ? maxPoolEnd(stns, dateStr) : maxClassroomEnd(stns, dateStr);

const nRes = (stns: SettingsManager, dateStr: string, cat: ReservationCategoryT) =>
	Math.floor((maxEnd(stns, dateStr, cat) - minStart(stns, dateStr, cat)) / inc(stns, dateStr));

/**
 * @returns array of 'HH:MM:SS'
 */
export const getStartEndTimesHHMMSS = (
	stns: SettingsManager,
	dateStr: string,
	cat: ReservationCategoryT
) =>
	Array(nRes(stns, dateStr, cat) + 1)
		.fill(undefined)
		.map((v, i) => dtu.minToHHMM(minStart(stns, dateStr, cat) + i * inc(stns, dateStr)));

/**
 * @returns array of 'HH:MM'
 */
export const getStartEndTimesHHMM = (
	stns: SettingsManager,
	dateStr: string,
	cat: ReservationCategoryT
) => getStartEndTimesHHMMSS(stns, dateStr, cat).map((t) => t.substring(0, 5));

/**
 * @returns array of 'HH:MM'
 */
export const startTimesHHMM = (stns: SettingsManager, dateStr: string, cat: ReservationCategoryT) =>
	getStartEndTimesHHMM(stns, dateStr, cat).slice(0, -1);

/**
 * @returns array of 'HH:MM'
 */
export const endTimesHHMM = (stns: SettingsManager, dateStr: string, cat: ReservationCategoryT) =>
	getStartEndTimesHHMM(stns, dateStr, cat).slice(1);

export function minValidDateStr(
	stns: SettingsManager,
	category: ReservationCategoryT,
	now = Date.now()
) {
	const today = dtu.getYYYYMMDD(now);
	const tomorrow = dtu.addCalendarDays(today, 1);
	if (category === ReservationCategory.openwater) {
		return now < openwaterResCutoffDayjs(stns, tomorrow).valueOf()
			? tomorrow
			: dtu.addCalendarDays(today, 2);
	}

	const slots = startTimesHHMM(stns, today, category);
	const last = slots[slots.length - 1];
	return last && beforeResCutoff(stns, today, last, category, now) ? today : tomorrow;
}

export function maxValidDateStr(stns: SettingsManager, now = Date.now()) {
	const today = dtu.getYYYYMMDD(now);
	return dtu.addCalendarDays(today, stns.getReservationLeadTimeDays(today));
}
