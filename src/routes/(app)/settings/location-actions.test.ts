import { describe, expect, it } from 'vitest';
import { createFakeServices } from '#lib/server/testing/fakes.ts';
import { locationIssues, moveInOrder, runLocationAction } from './location-actions';

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
};

describe('moveInOrder', () => {
	it('moves an id one place', () => {
		expect(moveInOrder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
		expect(moveInOrder(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
	});

	it('keeps the order at an end or for an unknown id', () => {
		expect(moveInOrder(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
		expect(moveInOrder(['a', 'b'], 'b', 1)).toEqual(['a', 'b']);
		expect(moveInOrder(['a', 'b'], 'x', 1)).toEqual(['a', 'b']);
	});
});

describe('locationIssues', () => {
	it('keeps name and moveToId and puts the rest on the form', () => {
		expect(
			locationIssues([
				{ path: 'name', message: 'Taken' },
				{ path: 'name', message: 'Second' },
				{ path: 'id', message: 'Default' }
			])
		).toEqual({ name: 'Taken', _form: 'Default' });
	});
});

describe('runLocationAction', () => {
	it('adds, renames, moves and sets the default', async () => {
		const { locations } = createFakeServices();
		const added = await runLocationAction(locations, 'createLocation', form({ name: 'Dresser' }));
		expect(added).toMatchObject({ ok: true, message: 'Added Dresser' });
		const [closet, dresser] = await locations.list();

		const renamed = await runLocationAction(
			locations,
			'renameLocation',
			form({ id: dresser.id, name: 'Chest' })
		);
		expect(renamed).toMatchObject({ ok: true, message: 'Renamed to Chest' });

		await runLocationAction(locations, 'moveLocation', form({ id: dresser.id, direction: 'up' }));
		expect((await locations.list()).map((entry) => entry.name)).toEqual(['Chest', 'Closet']);

		const made = await runLocationAction(locations, 'setDefault', form({ id: dresser.id }));
		expect(made).toMatchObject({ ok: true, message: 'New items go to Chest' });
		expect((await locations.get(closet.id))?.isDefault).toBe(false);
	});

	it('gives a taken name as an issue on the name field', async () => {
		const { locations } = createFakeServices();
		await locations.list();
		const result = await runLocationAction(locations, 'createLocation', form({ name: 'closet' }));
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.issues.name).toMatch(/exists/);
			expect(result.values.name).toBe('closet');
		}
	});

	it('archives and moves the items, and names how many moved', async () => {
		const services = createFakeServices();
		const bin = await services.locations.create('Bin');
		const closet = await services.locations.getDefault();
		await services.items.create({
			category: 'tops',
			section: 'Tees',
			name: 'Tee',
			locationId: bin.id
		});
		const result = await runLocationAction(
			services.locations,
			'archiveLocation',
			form({ id: bin.id, moveToId: closet.id })
		);
		expect(result).toMatchObject({
			ok: true,
			message: 'Archived Bin. Moved 1 item to Closet'
		});
		expect((await services.locations.list()).map((entry) => entry.name)).toEqual(['Closet']);
	});

	it('asks where the items go, and refuses to archive the default', async () => {
		const { locations } = createFakeServices();
		const bin = await locations.create('Bin');
		const closet = await locations.getDefault();
		const none = await runLocationAction(locations, 'archiveLocation', form({ id: bin.id }));
		expect(!none.ok && none.issues.moveToId).toBe('Choose where the items go.');
		const def = await runLocationAction(
			locations,
			'archiveLocation',
			form({ id: closet.id, moveToId: bin.id })
		);
		expect(!def.ok && def.issues._form).toMatch(/default/);
	});

	it('treats an unknown id as gone', async () => {
		const { locations } = createFakeServices();
		const result = await runLocationAction(
			locations,
			'renameLocation',
			form({ id: 'nope', name: 'X' })
		);
		expect(!result.ok && result.issues._form).toBe('That location is gone. Reload the page.');
	});
});
