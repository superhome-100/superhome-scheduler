import { describe, expect, it, vi } from 'vitest';
import { SettingsManager, type Settings } from '../src/lib/settings';
import {
	isAutoPlatformAvailableOnThisDate,
	isAutoPlatformCbsAvailableOnThisDate,
	isCbsAvailableOnThisDate
} from '../src/lib/utils';

vi.mock('../src/lib/stores', () => ({ viewMode: null }));
vi.mock('../src/lib/client/stores', () => ({ storedUsers: null }));
vi.mock('../src/lib/autoAssign', () => ({ assignHourlySpaces: null }));

describe('Independent platform schedules', () => {
	const settings = new SettingsManager({
		autoPlatformAvailableOnTheseDaysOfTheWeek: {
			default: [2, 3, 7],
			entries: [{
				name: 'autoPlatformAvailableOnTheseDaysOfTheWeek',
				value: [],
				startDate: '2026-12-22',
				endDate: '2026-12-22'
			}]
		},
		cbsAvailableOnTheseDaysOfTheWeek: { default: [2, 5], entries: [] },
		autoPlatformCbsAvailableOnTheseDaysOfTheWeek: {
			default: [1, 2, 7],
			entries: [{
				name: 'autoPlatformCbsAvailableOnTheseDaysOfTheWeek',
				value: [],
				startDate: '2026-12-28',
				endDate: '2026-12-29'
			}]
		}
	} as unknown as Settings);

	it.each([
		['2026-12-21', false, true, false],
		['2026-12-22', true, true, false],
		['2026-12-23', false, false, true],
		['2026-12-25', true, false, false],
		['2026-12-27', false, true, true],
		['2026-12-28', false, false, false],
		['2026-12-29', true, false, true],
		['2027-01-04', false, true, false]
	] as const)('checks all three services on %s', (date, competition, platformCbs, platform) => {
		expect(isCbsAvailableOnThisDate(settings, date)).toBe(competition);
		expect(isAutoPlatformCbsAvailableOnThisDate(settings, date)).toBe(platformCbs);
		expect(isAutoPlatformAvailableOnThisDate(settings, date)).toBe(platform);
	});
});
