import { describe, expect, test } from 'vitest';
import { assignRsvsToBuoys } from '$lib/autoAssign/assignRsvsToBuoys';
import { ReservationType, type Buoys, type OWReservation } from '$types';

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
