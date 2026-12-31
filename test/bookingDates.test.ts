import { afterEach, describe, expect, it, vi } from 'vitest';
import { addCalendarDays, getYYYYMM, getYYYYMMDD } from '../src/lib/datetimeUtils';
import {
	beforeCancelCutoff,
	beforeResCutoff,
	maxValidDateStr,
	minValidDateStr,
	minutesUntilStart
} from '../src/lib/reservationTimes';
import { fallbackSettingsManager as settings } from '../src/lib/settings';
import { storedCurrentDay } from '../src/lib/client/clock';

const at = (local: string) => Date.parse(local + '+08:00');

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('Panglao booking calendar', () => {
	it('uses the lead time effective in Manila, including January 1', () => {
		const lead = vi
			.spyOn(settings, 'getReservationLeadTimeDays')
			.mockImplementation((day) => (day === '2027-01-01' ? 45 : 30));
		const midnight = at('2027-01-01T00:00:00');
		expect(maxValidDateStr(settings, midnight - 1)).toBe('2027-01-30');
		expect(maxValidDateStr(settings, midnight)).toBe('2027-02-15');
		expect(lead).toHaveBeenLastCalledWith('2027-01-01');
		expect(getYYYYMM(new Date(midnight))).toBe('2027-01');
		expect(getYYYYMMDD('2026-12-31T16:00:00Z')).toBe('2027-01-01');
		expect(getYYYYMMDD(midnight - 1)).toBe('2026-12-31');
		expect(addCalendarDays('2028-03-01', -1)).toBe('2028-02-29');
	});

	it('uses the dive date when the OW cutoff setting changes', () => {
		vi.spyOn(settings, 'getReservationCutOffTime').mockImplementation((day) =>
			day === '2027-01-01' ? '16:30' : '18:00'
		);
		const cutoff = at('2026-12-31T16:30');
		expect(minValidDateStr(settings, 'openwater', cutoff - 1)).toBe('2027-01-01');
		expect(minValidDateStr(settings, 'openwater', cutoff)).toBe('2027-01-02');
		expect(beforeResCutoff(settings, '2027-01-01', '09:00', 'openwater', cutoff)).toBe(false);
	});

	it.each(['pool', 'classroom'] as const)('moves %s to tomorrow at the final start', (category) => {
		const last = at('2026-12-31T19:30');
		expect(minValidDateStr(settings, category, last - 1)).toBe('2026-12-31');
		expect(minValidDateStr(settings, category, last)).toBe('2027-01-01');
	});

	it.each(['2027-03-14', '2027-11-07'])('uses elapsed minutes on US clock changes (%s)', (date) => {
		const now = at(date + 'T08:30');
		expect(minutesUntilStart(date, '09:30:00', now)).toBe(60);
		expect(beforeCancelCutoff(settings, date, '09:30', 'pool', now)).toBe(false);
		expect(beforeCancelCutoff(settings, date, '09:31', 'pool', now)).toBe(true);
		expect(beforeResCutoff(settings, date, '08:30', 'pool', now)).toBe(false);
	});

	it('refreshes open views at midnight and on resume, and stops on unsubscribe', () => {
		vi.useFakeTimers();
		vi.setSystemTime(at('2026-12-31T23:59:59'));
		vi.stubGlobal('window', Object.assign(new EventTarget(), { clearTimeout, setTimeout }));
		vi.stubGlobal('document', new EventTarget());
		const days: string[] = [];
		const stop = storedCurrentDay.subscribe((day) => days.push(day));
		try {
			vi.advanceTimersByTime(1000);
			vi.setSystemTime(at('2027-01-02T00:10'));
			document.dispatchEvent(new Event('visibilitychange'));
			expect(days).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
		} finally {
			stop();
			vi.unstubAllGlobals();
		}
		expect(vi.getTimerCount()).toBe(0);
	});
});
