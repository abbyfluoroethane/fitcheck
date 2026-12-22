import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { schema, type Db } from './db';
import { NotFoundError, ValidationError } from './errors';
import { adoptUnowned, createItemService } from './items';
import { createLocationService } from './locations';
import { createProfileService } from './profile';
import { createTestDb } from './testing/db';
import { describeLocationServiceContract } from './testing/location-service.contract';

const servicesOf = (db: Db, ownerId: string) => ({
	items: createItemService(db, ownerId),
	locations: createLocationService(db, ownerId),
	profile: createProfileService(db, ownerId)
});

describeLocationServiceContract('sqlite', () => servicesOf(createTestDb(), 'owner-a'));

describe('location service on SQLite', () => {
	it("treats another user's location as unknown everywhere", async () => {
		const db = createTestDb();
		const a = servicesOf(db, 'owner-a');
		const b = servicesOf(db, 'owner-b');
		const cabin = await a.locations.create('Cabin');
		const mine = await b.locations.getDefault();
		expect(mine.id).not.toBe(cabin.id);
		expect(await b.locations.get(cabin.id)).toBeNull();
		expect((await b.locations.list()).map((entry) => entry.name)).toEqual(['Closet']);
		await expect(b.locations.rename(cabin.id, 'X')).rejects.toBeInstanceOf(NotFoundError);
		await expect(b.locations.setDefault(cabin.id)).rejects.toBeInstanceOf(NotFoundError);
		await expect(b.locations.archive(cabin.id, mine.id)).rejects.toBeInstanceOf(NotFoundError);
		await expect(b.locations.reorder([mine.id, cabin.id])).rejects.toBeInstanceOf(ValidationError);
		await expect(
			b.items.create({ category: 'tops', section: 'T-shirts', name: 'Tee', locationId: cabin.id })
		).rejects.toBeInstanceOf(ValidationError);
		await expect(b.profile.update({ currentLocationId: cabin.id })).rejects.toBeInstanceOf(
			ValidationError
		);
		await expect(b.items.markClean(cabin.id)).rejects.toBeInstanceOf(NotFoundError);
		// The same name is fine for another user.
		await expect(b.locations.create('Cabin')).resolves.toMatchObject({ name: 'Cabin' });
	});

	it("does not move another user's items, and keeps their counts apart", async () => {
		const db = createTestDb();
		const a = servicesOf(db, 'owner-a');
		const b = servicesOf(db, 'owner-b');
		const theirs = await b.items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
		const closet = await a.locations.getDefault();
		await expect(a.items.bulkUpdate([theirs.id], { wear: 'dirty' })).rejects.toBeInstanceOf(
			NotFoundError
		);
		expect((await b.items.get(theirs.id))?.wear).toBe('clean');
		expect((await a.locations.get(closet.id))?.itemCount).toBe(0);
	});

	it('puts adopted items in the default location of the new owner', async () => {
		const db = createTestDb();
		const now = '2026-01-01T00:00:00.000Z';
		db.insert(schema.item)
			.values({
				id: 'OLD',
				ownerId: '',
				groupId: 'OLD',
				category: 'tops',
				section: 'T-shirts',
				name: 'Old tee',
				createdAt: now,
				updatedAt: now
			})
			.run();
		expect(adoptUnowned(db, 'owner-a')).toBe(1);
		const { items, locations } = servicesOf(db, 'owner-a');
		const closet = await locations.getDefault();
		expect((await items.get('OLD'))?.locationId).toBe(closet.id);
		const row = db.select().from(schema.item).where(eq(schema.item.id, 'OLD')).get();
		expect(row?.locationId).toBe(closet.id);
		expect(closet.itemCount).toBe(1);
	});

	it('reads an item with no location as in the default location', async () => {
		const db = createTestDb();
		const { items, locations } = servicesOf(db, 'owner-a');
		const made = await items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
		db.update(schema.item).set({ locationId: null }).where(eq(schema.item.id, made.id)).run();
		const closet = await locations.getDefault();
		expect((await items.get(made.id))?.locationId).toBe(closet.id);
	});
});
