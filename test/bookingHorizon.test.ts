import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { modifyReservation, submitReservation } from '../src/lib/server/reservation';
import { fallbackSettingsManager as settings } from '../src/lib/settings';
import type { User } from '../src/types';

const { update, original } = vi.hoisted(() => ({
	update: vi.fn(),
	original: {
		id: 'reservation',
		user: 'coach',
		category: 'openwater',
		date: '2027-01-02',
		status: 'confirmed',
		resType: 'course',
		numStudents: 3,
		owTime: 'AM',
		startTime: '09:00:00',
		endTime: '11:00:00',
		buoy: 'auto',
		buddies: [],
		maxDepth: 20
	}
}));

vi.mock('../src/lib/server/supabase', () => ({
	supabaseServiceRole: {
		from: () => ({
			select() {
				return this;
			},
			eq() {
				return this;
			},
			in() {
				return this;
			},
			or() {
				return this;
			},
			single() {
				return this;
			},
			overrideTypes: () => ({ throwOnError: () => ({ data: original }) }),
			throwOnError: () => ({ data: [] }),
			update
		})
	}
}));
vi.mock('../src/lib/server/push', () => ({
	pushNotificationService: { sendReservationModified: vi.fn() }
}));
vi.mock('../src/lib/autoAssign', () => ({ assignRsvsToBuoys: () => ({ unassigned: [] }) }));
vi.mock('../src/lib/stores', () => ({ viewMode: null }));
vi.mock('../src/lib/client/stores', () => ({ storedUsers: null }));

const actor = { id: 'coach' } as User;
function request(date: string, count = 3) {
	const fields: Record<string, string> = {
		id: original.id,
		date,
		category: original.category,
		buddies: '[]',
		numStudents: String(count)
	};
	return { has: (k: string) => k in fields, get: (k: string) => fields[k] };
}

describe('Server booking horizon', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2027-01-01T00:30:00+08:00'));
		vi.spyOn(settings, 'getOpenForBusiness').mockReturnValue(true);
		vi.spyOn(settings, 'getOpenwaterAmBookable').mockReturnValue(true);
		update.mockReset().mockReturnValue({
			eq() {
				return this;
			},
			select() {
				return this;
			},
			single: () => ({ data: original })
		});
	});
	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it('checks new and changed dates before any writes', async () => {
		const late = request('2027-02-01');
		await expect(submitReservation(actor, late, settings)).rejects.toThrow('2027-01-31');
		await expect(modifyReservation(actor, late, settings)).rejects.toThrow('2027-01-31');
		await expect(modifyReservation(actor, request('2027-02-30'), settings)).rejects.toThrow(
			'valid reservation date'
		);
		expect(update).not.toHaveBeenCalled();
	});

	it('allows moving to the inclusive last day', async () => {
		await modifyReservation(actor, request('2027-01-31'), settings);
		expect(update).toHaveBeenCalledWith(expect.objectContaining({ date: '2027-01-31' }));
	});

	it('preserves permitted reductions on the original date after cutoff', async () => {
		vi.setSystemTime(new Date('2027-01-01T18:00:00+08:00'));
		vi.spyOn(settings, 'getReservationLeadTimeDays').mockReturnValue(0);
		await modifyReservation(actor, request(original.date, 2), settings);
		expect(update).toHaveBeenCalledWith(expect.objectContaining({ numStudents: 2 }));
		await expect(modifyReservation(actor, request(original.date, 4), settings)).rejects.toThrow(
			'expired'
		);
		expect(update).toHaveBeenCalledTimes(1);
	});
});
