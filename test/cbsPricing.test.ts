import { describe, expect, it } from 'vitest';
import type { Tables } from '../src/lib/supabase.types';
import { getPriceForReservation } from '../src/utils/reservations';

describe('Open water CBS prices', () => {
	const rates = { platformCBSOW: 1800, 'comp-setupOW': 2500 } as Tables<'PriceTemplates'>;

	it.each([
		['autonomousPlatformCBS', 1800],
		['competitionSetupCBS', 2500]
	] as const)('uses the dedicated rate for %s', (resType, expected) => {
		const rsv = { category: 'openwater', resType } as Tables<'Reservations'>;
		expect(getPriceForReservation(rsv, rates)).toBe(expected);
	});

	it('does not assign a current rate to historical CBS reservations', () => {
		const rsv = { category: 'openwater', resType: 'cbs' } as Tables<'Reservations'>;
		expect(() => getPriceForReservation(rsv, rates)).toThrow('assert: cbs');
	});
});
