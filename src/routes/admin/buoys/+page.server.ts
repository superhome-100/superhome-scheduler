import { error, fail, redirect } from '@sveltejs/kit';
import { supabaseServiceRole as db } from '$lib/server/supabase';
import { getYYYYMMDD } from '$lib/datetimeUtils';
import { protectedBuoy, readAttributes, validName } from './buoys';
import type { Actions, PageServerLoad } from './$types';

async function isAdmin(locals: App.Locals) {
	const { user } = await locals.safeGetSession();
	return user?.privileges === 'admin' && user.status === 'active';
}

export const load = async ({ locals }: Parameters<PageServerLoad>[0]) => {
	if (!(await isAdmin(locals))) redirect(303, '/');
	const { data, error: issue } = await locals.supabase.from('Buoys').select('*').order('name');
	if (issue) error(500, 'Could not load buoys.');
	return { buoys: data };
};

export const actions = {
	default: async ({ request, locals }) => {
		if (!(await isAdmin(locals))) return fail(403, { message: 'Active admin access required.' });
		const form = await request.formData();
		const attrs = readAttributes(form);
		if (!attrs)
			return fail(400, { message: 'Check equipment and enter a whole depth of 0 m or more.' });
		const name = String(form.get('name') ?? '').trim();
		const id = form.get('id');
		if (id === '') {
			if (!validName(name))
				return fail(400, {
					message:
						'Use a non-reserved name starting with a letter or digit (up to 40 letters, numbers, spaces, - or _).'
				});
			const { error: issue } = await db.from('Buoys').insert({ name, ...attrs });
			if (issue?.code === '23505') return fail(409, { message: 'That buoy name already exists.' });
			if (issue) return fail(500, { message: 'Could not add the buoy.' });
			return { name };
		}
		if (typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id))
			return fail(400, { message: 'Invalid buoy ID.' });
		const { data: current, error: readError } = await db
			.from('Buoys')
			.select('*')
			.eq('id', id)
			.maybeSingle();
		if (readError) return fail(500, { message: 'Could not check the current buoy.' });
		const conflict = 'Buoy changed since you opened it. Refresh and review the latest values.';
		if (!current || current.updatedAt !== form.get('updatedAt'))
			return fail(409, { message: conflict });
		if (protectedBuoy(current) || name !== current.name)
			return fail(403, { message: 'This record or name is protected.' });

		if (current.isActive && !attrs.isActive) {
			const { count, error: checkError } = await db
				.from('Reservations')
				.select('id', { head: true, count: 'exact' })
				.eq('category', 'openwater')
				.eq('buoy', name)
				.in('status', ['pending', 'confirmed'])
				.gte('date', getYYYYMMDD());
			if (checkError || count === null)
				return fail(500, { message: 'Could not check reservations. Try again.' });
			if (count && form.get('confirmCount') !== String(count)) {
				return fail(409, {
					count,
					message:
						String(count) +
						' pending or confirmed reservation(s) from today onward are assigned to ' +
						name +
						'. They will stay assigned. Confirm to deactivate.'
				});
			}
		}
		const { data, error: issue } = await db
			.from('Buoys')
			.update(attrs)
			.eq('id', id)
			.eq('updatedAt', current.updatedAt)
			.select('id')
			.maybeSingle();
		if (issue) return fail(500, { message: 'Could not save the buoy.' });
		if (!data) return fail(409, { message: conflict });
		return { name };
	}
} satisfies Actions;
