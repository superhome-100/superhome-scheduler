import { describe, expect, test, vi } from 'vitest';
import { assignRsvsToBuoys, setBuoyToReservations } from '$lib/autoAssign/assignRsvsToBuoys';
import { ReservationType, type Buoys, type OWReservation } from '$types';
import { checkOWSpaceAvailable } from '../../src/utils/validation';

vi.mock('$lib/server/user', () => ({ getUsersById: vi.fn() }));
vi.mock('$lib/server/supabase', () => ({ supabaseServiceRole: null }));

const buoy = (name: string, options: Partial<Buoys> = {}): Buoys => ({
	id: name,
	name,
	maxDepth: 40,
	pulley: false,
	bottomPlate: false,
	largeBuoy: false,
	extraBottomWeight: false,
	isActive: true,
	createdAt: '',
	updatedAt: '',
	...options
});

const reservation = (options: Partial<OWReservation> = {}): OWReservation => ({
	id: 'reservation',
	user: 'diver',
	buddies: [],
	buoy: 'auto',
	resType: ReservationType.course,
	maxDepth: 30,
	pulley: false,
	bottomPlate: false,
	largeBuoy: false,
	shortSession: false,
	numStudents: 1,
	...options
} as OWReservation);

describe('explicit open water buddy bookings', () => {
	const buoys = [buoy('R'), buoy('I', { maxDepth: 60 }), buoy('Z', { maxDepth: 80 })];
	const solo = (user: string, maxDepth = 35) =>
		reservation({ id: user, user, resType: ReservationType.autonomous, numStudents: null, maxDepth });
	const booking = (users: string, manual: Record<string, string> = {}) =>
		[...users].map((user) => ({
			...solo(user),
			buddies: [...users].filter((id) => id !== user),
			buoy: manual[user] ?? 'auto'
		}));
	const groups = (divers: OWReservation[]) => {
		const { assignments, unassigned } = assignRsvsToBuoys(buoys, divers);
		expect(unassigned).toEqual([]);
		return Object.values(assignments)
			.map((group) => group.map((r) => r.user).sort().join(''))
			.sort();
	};

	test('leaves a solo alone rather than splitting either booked trio', () => {
		const divers = [...booking('ABC'), ...booking('DEF'), solo('G')];
		expect(groups(divers)).toEqual(['ABC', 'DEF', 'G']);
		expect(groups([...divers].reverse())).toEqual(['ABC', 'DEF', 'G']);
	});

	test('preserves a four-person booking as well', () => {
		expect(groups([...booking('ABCD'), solo('E')])).toEqual(['ABCD', 'E']);
		expect(checkOWSpaceAvailable([buoy('R')], booking('ABCD')[0], []).status).toBe('success');
	});

	test('still splits a depth-matched trio to make two pairs', () => {
		expect(groups([solo('A'), solo('B'), solo('C'), solo('D')]).map((g) => g.length)).toEqual([2, 2]);
	});

	test('never creates a group of four from independent Auto reservations', () => {
		const available = Array.from({ length: 20 }, (_, i) => buoy(String(i)));
		for (let n = 1; n <= 30; n++) {
			const divers = Array.from({ length: n }, (_, i) => solo(String(i), 10 + (i * 17) % 70));
			const { assignments, unassigned } = assignRsvsToBuoys(available, divers);
			const assigned = Object.values(assignments);
			expect(unassigned).toEqual([]);
			expect(assigned.every((group) => group.length <= 3)).toBe(true);
			expect(new Set(assigned.flat()).size).toBe(n);
		}
	});

	test('does not turn two separately booked pairs into a group of four', () => {
		expect(groups([...booking('AB'), ...booking('CD')])).toEqual(['AB', 'CD']);
	});

	test('preserves four explicit manual assignments to one buoy', () => {
		expect(groups([...'ABCD'].map((user) => ({ ...solo(user), buoy: 'I' })))).toEqual(['ABCD']);
	});

	test('allows four when a booked trio follows a manual assignment to an occupied buoy', () => {
		const assigned = { ...solo('D'), buoy: 'I' };
		const trio = booking('ABC', { A: 'I' });
		for (const input of [[assigned, ...trio], [...trio, assigned]]) {
			const result = setBuoyToReservations(buoys, input);
			expect(result.filter((r) => r._buoy === 'I').map((r) => r.user).sort()).toEqual([
				'A', 'B', 'C', 'D'
			]);
			expect(result.filter((r) => r.buoy === 'auto').map((r) => r.user).sort()).toEqual(['B', 'C']);
		}
	});

	test('can take the independent diver from a group containing a booked pair', () => {
		expect(groups([...booking('AB'), solo('C', 40), solo('D', 30)])).toEqual(['AB', 'CD']);
	});

	test('fills an available space in a booked pair', () => {
		expect(groups([...booking('ABC'), ...booking('DE'), solo('F')])).toEqual(['ABC', 'DEF']);
	});

	test('follows one manual buoy without changing the other reservations from Auto', () => {
		const divers = [...booking('ABC', { A: 'I' }), solo('D', 45), solo('E', 45)];
		for (const input of [divers, [...divers].reverse()]) {
			const result = setBuoyToReservations(buoys, input);
			expect(result.filter((r) => r._buoy === 'I').map((r) => r.user).sort()).toEqual(['A', 'B', 'C']);
			expect(result.find((r) => r.user === 'B')?.buoy).toBe('auto');
			expect(result.find((r) => r.user === 'C')?.buoy).toBe('auto');
		}
	});

	test('keeps the manually anchored pair together when another diver needs a partner', () => {
		const divers = [...booking('AB', { A: 'I' }), solo('C', 45), solo('D', 45)];
		const { assignments } = assignRsvsToBuoys(buoys, divers);
		expect(assignments.I.map((r) => r.user).sort()).toEqual(['A', 'B']);
		expect(groups(divers)).toEqual(['AB', 'CD']);
	});

	test('keeps session boundaries and reserved buoys separate', () => {
		const [a, b] = booking('AB', { A: 'I' });
		expect(groups([a, { ...b, shortSession: true }])).toEqual(['A', 'B']);
		for (const name of ['CBS', 'PRO_SAFETY']) {
			const { assignments } = assignRsvsToBuoys([...buoys, buoy(name)], [{ ...a, buoy: name }, b]);
			expect(assignments[name].map((r) => r.user)).toEqual(['A']);
		}
	});

	test.each(['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'])(
		'respects different manual buoys in input order %s',
		(order) => {
			const divers = booking(order, { A: 'I', B: 'R' });
			const result = setBuoyToReservations(buoys, divers);
			expect(result.find((r) => r.user === 'A')?._buoy).toBe('I');
			expect(result.find((r) => r.user === 'B')?._buoy).toBe('R');
			expect(result.find((r) => r.user === 'C')?.buoy).toBe('auto');
		}
	);

	test('reports the remaining solo as unassigned when no active buoy is left', () => {
		const divers = [...booking('ABC', { A: 'I' }), solo('D')];
		const result = assignRsvsToBuoys([buoy('I')], divers);
		expect(result.assignments.I.map((r) => r.user).sort()).toEqual(['A', 'B', 'C']);
		expect(result.unassigned.map((r) => r.user)).toEqual(['D']);
	});
});

describe('buoy equipment requests', () => {
	test('selects O for the 30m no-pulley large-buoy course', () => {
		const result = assignRsvsToBuoys([
			buoy('C'),
			buoy('O', { largeBuoy: true }),
			buoy('U', { maxDepth: 42, largeBuoy: true })
		], [reservation({ largeBuoy: true })]);
		expect(Object.keys(result.assignments)).toEqual(['O']);
		expect(result.unassigned).toEqual([]);
	});

	test('matches a requested bottom plate', () => {
		const result = assignRsvsToBuoys([
			buoy('C'), buoy('PLATE', { bottomPlate: true })
		], [reservation({ bottomPlate: true })]);
		expect(Object.keys(result.assignments)).toEqual(['PLATE']);
	});

	test('prefers a buoy with both requested options', () => {
		const result = assignRsvsToBuoys([
			buoy('LARGE', { largeBuoy: true }),
			buoy('PLATE', { bottomPlate: true }),
			buoy('BOTH', { largeBuoy: true, bottomPlate: true })
		], [reservation({ largeBuoy: true, bottomPlate: true })]);
		expect(Object.keys(result.assignments)).toEqual(['BOTH']);
	});

	test.each([false, null, undefined])(
		'keeps a shallower buddy request when the deepest buddy options are %s',
		(firstOption) => {
			const divers = [
				reservation({ id: 'deep', user: 'deep', buddies: ['shallow'],
					resType: ReservationType.autonomous, numStudents: null, maxDepth: 35,
					largeBuoy: firstOption, bottomPlate: firstOption }),
				reservation({ id: 'shallow', user: 'shallow', buddies: ['deep'],
					resType: ReservationType.autonomous, numStudents: null,
					largeBuoy: true, bottomPlate: true })
			];
			for (const input of [divers, [...divers].reverse()]) {
				const result = assignRsvsToBuoys([
					buoy('C'), buoy('BOTH', { largeBuoy: true, bottomPlate: true })
				], input);
				expect(Object.keys(result.assignments)).toEqual(['BOTH']);
				expect(result.assignments.BOTH).toHaveLength(2);
			}
		}
	);

	test('preserves the preference for fewer extras when no equipment is requested', () => {
		const result = assignRsvsToBuoys([
			buoy('C'), buoy('BOTH', { largeBuoy: true, bottomPlate: true })
		], [reservation()]);
		expect(Object.keys(result.assignments)).toEqual(['C']);
	});

	test('preserves the course no-pulley priority', () => {
		const result = assignRsvsToBuoys([
			buoy('NO_PULLEY'),
			buoy('PULLEY', { pulley: true, largeBuoy: true, bottomPlate: true })
		], [reservation({ largeBuoy: true, bottomPlate: true })]);
		expect(Object.keys(result.assignments)).toEqual(['NO_PULLEY']);
	});

	test('preserves manual assignments even on an inactive buoy without requested equipment', () => {
		const result = assignRsvsToBuoys([
			buoy('MANUAL', { isActive: false }),
			buoy('BOTH', { largeBuoy: true, bottomPlate: true })
		], [reservation({ buoy: 'MANUAL', largeBuoy: true, bottomPlate: true })]);
		expect(Object.keys(result.assignments)).toEqual(['MANUAL']);
	});
});
