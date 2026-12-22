import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../server/testing/fakes';
import type { Item } from '../shared/types';
import { laundryDone } from './actions';
import { groupByLocation, loadLaundry } from './load';

const form = (entries: [string, string][] = []) => {
	const data = new FormData();
	for (const [key, value] of entries) data.append(key, value);
	return data;
};

/** Closet (the default) and Cabin, with dirty and clean items in each. */
async function setup() {
	const services = createFakeServices();
	const closet = await services.locations.getDefault();
	const cabin = await services.locations.create('Cabin');
	const make = (name: string, more: { locationId?: string; wear?: string } = {}) =>
		services.items.create({ category: 'tops', section: 'T-shirts', name, ...more });
	const tee = await make('Tee', { wear: 'dirty' });
	const white = await services.items.addVariant(tee.id, { color: 'white' });
	const black = await services.items.addVariant(tee.id, { color: 'black', wear: 'dirty' });
	const clean = await make('Clean shirt');
	const fleece = await make('Fleece', { locationId: cabin.id, wear: 'dirty' });
	await make('Cabin socks', { locationId: cabin.id });
	const gone = await make('Old tee', { wear: 'dirty' });
	await services.items.archive(gone.id);
	return { services, closet, cabin, tee, white, black, clean, fleece, gone };
}

describe('groupByLocation', () => {
	const item = (id: string, locationId: string) => ({ id, locationId }) as Item;
	const locations = [
		{ id: 'a', name: 'Closet' },
		{ id: 'b', name: 'Cabin' },
		{ id: 'c', name: 'Bin' }
	];

	it('groups in the order of the locations and leaves out the empty ones', () => {
		const groups = groupByLocation([item('1', 'b'), item('2', 'a'), item('3', 'b')], locations);
		expect(groups.map((group) => [group.location?.name, group.items.map((i) => i.id)])).toEqual([
			['Closet', ['2']],
			['Cabin', ['1', '3']]
		]);
	});

	it('puts the items of an unknown location last', () => {
		const groups = groupByLocation([item('1', 'x'), item('2', 'c')], locations);
		expect(groups.map((group) => [group.location?.id ?? null, group.items.length])).toEqual([
			['c', 1],
			[null, 1]
		]);
	});

	it('gives no group for no items', () => {
		expect(groupByLocation([], locations)).toEqual([]);
	});
});

describe('loadLaundry', () => {
	it('lists every dirty variant of every location, by location', async () => {
		const { services, tee, black, fleece } = await setup();
		const data = await loadLaundry(services);
		expect(data.grouped).toBe(true);
		expect(
			data.groups.map((group) => [group.location?.name, group.items.map((item) => item.id).sort()])
		).toEqual([
			['Closet', [tee.id, black.id].sort()],
			['Cabin', [fleece.id]]
		]);
		// One entry for each dirty variant. The clean white variant and the archived item are out.
		expect(data.items).toHaveLength(3);
		expect(data.items.every((item) => item.wear === 'dirty')).toBe(true);
		expect(data.items.map((item) => item.id)).toEqual(
			data.groups.flatMap((group) => group.items.map((item) => item.id))
		);
	});

	it('does not group for a user with one location', async () => {
		const services = createFakeServices();
		await services.items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			wear: 'dirty'
		});
		const data = await loadLaundry(services);
		expect(data.grouped).toBe(false);
		expect(data.groups).toHaveLength(1);
		expect(data.items).toHaveLength(1);
	});

	it('is empty when nothing is dirty', async () => {
		const services = createFakeServices();
		await services.items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
		const data = await loadLaundry(services);
		expect(data.items).toEqual([]);
		expect(data.groups).toEqual([]);
	});
});

describe('laundryDone', () => {
	it('marks every dirty item of every location clean', async () => {
		const { services, gone, clean } = await setup();
		expect(await laundryDone(services, form())).toEqual({ ok: true, count: 3 });
		expect((await loadLaundry(services)).items).toEqual([]);
		expect((await services.items.get(clean.id))?.wear).toBe('clean');
		// An archived item stays as it is.
		expect((await services.items.get(gone.id))?.wear).toBe('dirty');
		expect(await laundryDone(services, form())).toEqual({ ok: true, count: 0 });
	});

	it('marks only one location clean when the form names it', async () => {
		const { services, cabin, fleece, tee } = await setup();
		expect(await laundryDone(services, form([['locationId', cabin.id]]))).toEqual({
			ok: true,
			count: 1
		});
		expect((await services.items.get(fleece.id))?.wear).toBe('clean');
		expect((await services.items.get(tee.id))?.wear).toBe('dirty');
	});

	it('refuses an unknown location', async () => {
		const { services } = await setup();
		const result = await laundryDone(services, form([['locationId', 'nope']]));
		expect(result.ok).toBe(false);
		expect((await loadLaundry(services)).items).toHaveLength(3);
	});
});
