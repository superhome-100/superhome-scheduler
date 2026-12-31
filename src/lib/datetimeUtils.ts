import dayjs, { type Dayjs } from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);

export { dayjs };

const panglaoZone = 'Asia/Manila';
// Format instants directly in the business zone. Do not reconstruct Manila wall
// time in the device zone, where it could fall in a daylight-saving gap.
const businessDate = new Intl.DateTimeFormat('en-US', {
	timeZone: panglaoZone, year: 'numeric', month: '2-digit', day: '2-digit'
});

export const fromPanglaoDateTimeStringToDayJs = (date: string, time?: string) =>
	dayjs.tz(date + (time ? `T${time}` : ''), panglaoZone);

export const PanglaoDayJs = (
	date?: string | number | dayjs.Dayjs | Date | null | undefined
): Dayjs => dayjs.tz(date, panglaoZone);

// Calendar arithmetic on date-only values must never pass through host-local midnight.
export const addCalendarDays = (date: string, days: number) =>
	dayjs.utc(date).add(days, 'day').format('YYYY-MM-DD');

export const firstOfMonthStr = (dateStr: string) => {
	return dateStr.slice(0, 7) + '-01';
};

export const minToHHMM = (min: number) =>
	`${Math.floor(min / 60)}`.padStart(2, '0') + ':' + `${min % 60}`.padStart(2, '0') + ':00';

const timeStrRE = /([0-9]*[0-9]):([0-9][0-9])(:[0-9][0-9])?/;

export const parseHM = (timeStr: string): { hour: number; min: number } => {
	let m = timeStrRE.exec(timeStr);
	if (!m) throw new Error('Invalid time string');
	const hour = parseInt(m[1]);
	const min = parseInt(m[2]);
	return { hour, min };
};

export const completeHHMM = (timeStr: string) => minToHHMM(timeStrToMin(timeStr));

export function timeStrToMin(timeStr: string): number {
	let p = parseHM(timeStr);
	return 60 * p.hour + p.min;
}

export function timeGE(timeA: string, timeB: string) {
	let pA = parseHM(timeA);
	let pB = parseHM(timeB);
	if (pA.hour == pB.hour) {
		return pA.min >= pB.min;
	} else {
		return pA.hour > pB.hour;
	}
}

export function timeLT(timeA: string, timeB: string) {
	return !timeGE(timeA, timeB);
}

// Date and epoch values represent instants. Calendar strings and Dayjs values
// already carry their intended calendar fields.
export const getYYYYMMDD = (date: Date | number | string | Dayjs = Date.now()) => {
	if (dayjs.isDayjs(date)) return date.format('YYYY-MM-DD');
	if (typeof date === 'string' && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(date)) {
		return dayjs.utc(date).format('YYYY-MM-DD');
	}
	const instant = typeof date === 'string' ? Date.parse(date) : date;
	const fields = Object.fromEntries(businessDate.formatToParts(instant).map(p => [p.type, p.value]));
	return `${fields.year}-${fields.month}-${fields.day}`;
};

export const getYYYYMM = (date?: Date | number | string | Dayjs) =>
	getYYYYMMDD(date).slice(0, 7);
