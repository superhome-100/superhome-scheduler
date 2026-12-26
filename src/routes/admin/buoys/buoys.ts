import type { Tables } from '$lib/supabase.types';
type Buoy = Tables<'Buoys'>;

export const equipment = [
	['pulley', 'Pulley'],
	['extraBottomWeight', 'Extra Bottom Weight'],
	['bottomPlate', 'Bottom Plate'],
	['largeBuoy', 'Large Buoy']
] as const;

export function protectedBuoy(b: Buoy) {
	return (
		/^(CBS.*|PRO_SAFETY|OTHER|Canceled .*)$/i.test(b.name) ||
		b.maxDepth === null ||
		equipment.some(([key]) => b[key] === null)
	);
}

export function validName(name: string) {
	return (
		/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/.test(name) &&
		!/^(auto|CBS.*|PRO_SAFETY|OTHER|Canceled .*|constructor|prototype)$/i.test(name)
	);
}

export function readAttributes(form: FormData) {
	const depth = form.get('maxDepth');
	if (typeof depth !== 'string' || !/^\d+$/.test(depth) || !Number.isSafeInteger(Number(depth)))
		return null;
	for (const key of ['isActive', ...equipment.map(([key]) => key)]) {
		if (!['true', 'false'].includes(String(form.get(key)))) return null;
	}
	return {
		maxDepth: Number(depth),
		isActive: form.get('isActive') === 'true',
		pulley: form.get('pulley') === 'true',
		extraBottomWeight: form.get('extraBottomWeight') === 'true',
		bottomPlate: form.get('bottomPlate') === 'true',
		largeBuoy: form.get('largeBuoy') === 'true'
	};
}
