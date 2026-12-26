import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actions, load } from '../src/routes/admin/buoys/+page.server';
import { protectedBuoy } from '../src/routes/admin/buoys/buoys';

const db = vi.hoisted(() => ({
	from: vi.fn().mockReturnThis(),
	select: vi.fn().mockReturnThis(),
	eq: vi.fn().mockReturnThis(),
	in: vi.fn().mockReturnThis(),
	gte: vi.fn(),
	insert: vi.fn(),
	update: vi.fn().mockReturnThis(),
	maybeSingle: vi.fn()
}));
vi.mock('$lib/server/supabase', () => ({ supabaseServiceRole: db }));
const buoy = {
	id: '00000000-1111-2222-3333-444444444444',
	name: 'U',
	maxDepth: 42,
	pulley: false,
	bottomPlate: false,
	largeBuoy: true,
	extraBottomWeight: true,
	isActive: true,
	createdAt: '2026-12-24',
	updatedAt: '2026-12-24'
};

function event(overrides: Record<string, string> = {}, privileges = 'admin', status = 'active') {
	const body = new FormData();
	for (const [k, v] of Object.entries({ ...buoy, ...overrides })) body.set(k, String(v));
	return {
		locals: { safeGetSession: async () => ({ user: { privileges, status } }) },
		request: new Request('https://example.org/admin/buoys', { method: 'POST', body })
	} as unknown as Parameters<typeof actions.default>[0];
}
describe('Buoy administration', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		db.maybeSingle.mockReset().mockResolvedValue({ data: buoy });
		db.insert.mockResolvedValue({ error: null });
		db.gte.mockResolvedValue({ count: 2 });
	});
	it('blocks non-admin reads and writes and inactive admins', async () => {
		await expect(
			load(event({}, 'normal') as unknown as Parameters<typeof load>[0])
		).rejects.toMatchObject({ status: 303 });
		for (const args of [
			['normal', 'active'],
			['admin', 'inactive']
		]) {
			expect(await actions.default(event({}, ...args))).toMatchObject({ status: 403 });
		}
		expect(db.from).not.toHaveBeenCalled();
	});
	it.each(['auto', 'CBS', 'PRO_SAFETY', ' ', '__proto__'])(
		'rejects reserved or invalid name %s',
		async (name) => {
			expect(await actions.default(event({ id: '', name }))).toMatchObject({ status: 400 });
			expect(db.insert).not.toHaveBeenCalled();
		}
	);
	it.each(['-1', '', '2.5', 'NaN'])('rejects invalid depth %s', async (maxDepth) => {
		expect(await actions.default(event({ maxDepth }))).toMatchObject({ status: 400 });
	});
	it('creates only allowed fields and reports duplicate names', async () => {
		await actions.default(event({ id: '', name: ' U2 ', isActive: 'false' }));
		expect(db.insert).toHaveBeenCalledWith({
			name: 'U2',
			maxDepth: 42,
			isActive: false,
			pulley: false,
			largeBuoy: true,
			bottomPlate: false,
			extraBottomWeight: true
		});
		db.insert.mockResolvedValue({ error: { code: '23505' } });
		expect(await actions.default(event({ id: '', name: 'u' }))).toMatchObject({ status: 409 });
	});
	it('protects special and incomplete records and disallows renames', async () => {
		expect(protectedBuoy({ ...buoy, pulley: null })).toBe(true);
		expect(await actions.default(event({ name: 'RENAMED' }))).toMatchObject({ status: 403 });
		db.maybeSingle.mockResolvedValue({ data: { ...buoy, name: 'CBS' } });
		expect(await actions.default(event({ name: 'CBS' }))).toMatchObject({ status: 403 });
		expect(db.update).not.toHaveBeenCalled();
	});
	it('detects conflicts on read and write', async () => {
		expect(await actions.default(event({ updatedAt: 'old' }))).toMatchObject({ status: 409 });
		expect(db.update).not.toHaveBeenCalled();
		db.maybeSingle.mockResolvedValueOnce({ data: buoy }).mockResolvedValueOnce({ data: null });
		expect(await actions.default(event())).toMatchObject({ status: 409 });
		expect(db.eq).toHaveBeenCalledWith('updatedAt', buoy.updatedAt);
	});
	it('requires confirmation with the current reservation count before deactivation', async () => {
		for (const confirmCount of ['0', '1']) {
			expect(await actions.default(event({ isActive: 'false', confirmCount }))).toMatchObject({
				status: 409,
				data: { count: 2 }
			});
		}
		expect(db.update).not.toHaveBeenCalled();
		expect(await actions.default(event({ isActive: 'false', confirmCount: '2' }))).toEqual({
			name: 'U'
		});
		expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ isActive: false }));
		expect(db.eq).toHaveBeenCalledWith('buoy', 'U');
		expect(db.in).toHaveBeenCalledWith('status', ['pending', 'confirmed']);
	});
});
