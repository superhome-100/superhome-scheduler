import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get, type Readable, type Writable } from 'svelte/store';
import {
	storedBoatAssignments,
	storedCore_params,
	storedDayReservations,
	storedDayReservationsLoading,
	storedDayReservations_param,
	storedDaySettings,
	storedOWAdminComments,
	type CoreStore
} from '../src/lib/client/stores';
import { supabase_es } from '../src/lib/client/supabase_event_source';

vi.mock('../src/lib/stores', () => ({ viewMode: null }));
vi.mock('../src/lib/autoAssign', () => ({ assignHourlySpaces: null }));

const a = '2026-12-20';
const b = '2026-12-21';
const selectDay = (day: string) => storedDayReservations_param.set({ day });
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const subscriptions: Array<() => void> = [];
const pending: Array<{ table: string; day: string; resolve: (response: unknown) => void }> = [];

// Keep the real queries, subscriptions and cache. Control only the order of database replies.
const supabase = {
	from(table: string) {
		return {
			select() {
				return this;
			},
			eq(_field: string, day: string) {
				return {
					overrideTypes() {
						return this;
					},
					maybeSingle() {
						return this;
					},
					throwOnError() {
						return new Promise((resolve) => pending.push({ table, day, resolve }));
					}
				};
			}
		};
	}
};

function watch<T>(store: Readable<T>) {
	const stop = store.subscribe(() => {});
	subscriptions.push(stop);
	return stop;
}

async function reply(
	day: string,
	table = 'ReservationsEx',
	data: unknown = [{ date: day, status: 'confirmed', category: 'openwater' }]
) {
	const index = pending.findIndex((q) => q.day === day && q.table === table);
	expect(index).toBeGreaterThanOrEqual(0);
	pending.splice(index, 1)[0].resolve({ data });
	await flush();
}

beforeEach(() => {
	(storedCore_params as Writable<CoreStore>).set({
		supabase,
		user: { id: 'test' }
	} as unknown as CoreStore);
	selectDay(a);
});

afterEach(() => {
	subscriptions.splice(0).forEach((stop) => stop());
	expect(pending.splice(0)).toEqual([]);
});

describe('Single-day calendar requests', () => {
	it('keeps the new date when an earlier response arrives last', async () => {
		watch(storedDayReservations);
		selectDay(b);
		await reply(b);
		await reply(a);
		expect(get(storedDayReservations).map((r) => r.date)).toEqual([b]);
	});

	it('ignores a request started before returning to the month view', async () => {
		const leave = watch(storedDayReservations);
		leave();
		selectDay(b);
		watch(storedDayReservations);
		await reply(b);
		await reply(a);
		expect(get(storedDayReservations)[0].date).toBe(b);
	});

	it('handles a month-view refresh when the page subscribes before setting the new date', async () => {
		const leave = watch(storedDayReservations);
		await reply(a);
		leave();
		supabase_es.notify('Reservations');
		await flush();
		const backToMonth = watch(storedDayReservations);
		selectDay(b);
		await reply(b);
		await reply(a);
		expect(get(storedDayReservations)[0].date).toBe(b);
		backToMonth();
		watch(storedDayReservations);
		expect(get(storedDayReservations)[0].date).toBe(b);
	});

	it('clears old rows on re-entry until the current day arrives', async () => {
		const leave = watch(storedDayReservations);
		await reply(a);
		leave();
		selectDay(b);
		watch(storedDayReservations);
		expect.soft(get(storedDayReservations)).toEqual([]);
		await reply(b);
		expect(get(storedDayReservations)[0].date).toBe(b);
	});

	it('supersedes a pending request even when the selected day is cached', async () => {
		watch(storedDayReservations);
		await reply(a);
		selectDay(b);
		selectDay(a);
		expect.soft(get(storedDayReservationsLoading)).toBe(false);
		await reply(b);
		expect(get(storedDayReservations)[0].date).toBe(a);
	});

	it('does not stop the current loading indicator on a stale response', async () => {
		watch(storedDayReservations);
		selectDay(b);
		await reply(a);
		expect.soft(get(storedDayReservationsLoading)).toBe(true);
		expect.soft(get(storedDayReservations)).toEqual([]);
		await reply(b);
		expect(get(storedDayReservationsLoading)).toBe(false);
	});

	it('keeps the latest same-day refresh in both the view and cache', async () => {
		watch(storedDayReservations);
		supabase_es.notify('Reservations');
		await flush();
		expect(pending).toHaveLength(2);
		pending.reverse();
		await reply(a, 'ReservationsEx', []);
		await reply(a);
		expect.soft(get(storedDayReservations)).toEqual([]);
		selectDay(b);
		await reply(b);
		selectDay(a);
		expect(get(storedDayReservations)).toEqual([]);
	});

	it('protects boat assignments, comments and full flags independently', async () => {
		watch(storedBoatAssignments);
		watch(storedDaySettings);
		watch(storedOWAdminComments);
		selectDay(b);
		for (const day of [b, a]) {
			await reply(day, 'Boats', { assignments: { R: day } });
			await reply(day, 'BuoyGroupings', [{ date: day }]);
			await reply(day, 'DaySettings', [{ key: 'ow_am_full', value: day === b }]);
		}
		expect.soft(get(storedBoatAssignments).R).toBe(b);
		expect.soft(get(storedOWAdminComments)[0].date).toBe(b);
		expect(get(storedDaySettings).ow_am_full).toBe(true);
	});
});
