import { describe, expect, it } from 'vitest';
import { createItemService } from './items';
import { createProfileService } from './profile';
import { createTestDb } from './testing/db';
import { describeProfileServiceContract } from './testing/profile-service.contract';

describeProfileServiceContract('sqlite', () => {
	const db = createTestDb();
	return { items: createItemService(db, 'owner-a'), profile: createProfileService(db, 'owner-a') };
});

describe('profile service on SQLite', () => {
	it('keeps each profile private, and infers only from the owner own sizes', async () => {
		const db = createTestDb();
		const a = {
			items: createItemService(db, 'owner-a'),
			profile: createProfileService(db, 'owner-a')
		};
		const b = {
			items: createItemService(db, 'owner-b'),
			profile: createProfileService(db, 'owner-b')
		};
		const skirt = {
			category: 'dresses_skirts',
			section: 'Skirts',
			name: 'Skirt',
			sizeSystem: 'womens_plus_numeric',
			size: '22W'
		} as const;
		const mine = await a.items.create(skirt);
		const theirs = await b.items.create(skirt);
		await a.profile.update({
			addMeasurements: [{ kind: 'waist', value: 40 }],
			currentSizes: { womens_plus_numeric: '22W' }
		});
		expect((await b.profile.get()).history).toEqual([]);
		expect((await b.profile.get()).currentSizes).toEqual([]);
		expect((await a.items.get(mine.id))?.fitStatus).toBe('fits');
		expect((await b.items.get(theirs.id))?.fitStatus).toBeNull();
		const id = (await a.profile.get()).history[0].id;
		await expect(b.profile.update({ removeMeasurements: [id] })).rejects.toThrow(/No measurement/);
	});

	it('does not change updatedAt of an item when only the current size changes', async () => {
		const db = createTestDb();
		const items = createItemService(db, 'owner-a');
		const profile = createProfileService(db, 'owner-a');
		const made = await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			sizeSystem: 'womens',
			size: 'XL'
		});
		await profile.update({ currentSizes: { womens: 'XL' } });
		const after = await items.get(made.id);
		expect(after).toMatchObject({ fitStatus: 'fits', updatedAt: made.updatedAt });
	});
});
