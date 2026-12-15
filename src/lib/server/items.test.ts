import { describe, expect, it } from 'vitest';
import { schema } from './db';
import { NotFoundError } from './errors';
import { adoptUnowned, createItemService } from './items';
import { createTestDb } from './testing/db';
import { describeItemServiceContract } from './testing/item-service.contract';

describeItemServiceContract('sqlite', () => createItemService(createTestDb(), 'owner-a'));

function setup() {
	const db = createTestDb();
	return { db, items: createItemService(db, 'owner-a') };
}

describe('item service on SQLite', () => {
	it('matches % and _ in text only as plain characters', async () => {
		const { items } = setup();
		const percent = await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: '100% cotton'
		});
		const under = await items.create({ category: 'tops', section: 'T-shirts', name: 'a_b tee' });
		await items.create({ category: 'tops', section: 'T-shirts', name: 'plain tee' });
		await items.create({ category: 'tops', section: 'T-shirts', name: 'axb tee' });
		expect((await items.search({ text: '%' })).map((entry) => entry.id)).toEqual([percent.id]);
		expect((await items.search({ text: '_' })).map((entry) => entry.id)).toEqual([under.id]);
		expect(await items.search({ text: '\\' })).toEqual([]);
		expect(await items.search({ color: '%' })).toEqual([]);
	});

	it('finds an item by tag name and shows it one time', async () => {
		const { items } = setup();
		const made = await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			tags: ['goth', 'gothic']
		});
		const found = await items.search({ text: 'goth' });
		expect(found.map((entry) => entry.id)).toEqual([made.id]);
	});

	it('keeps the section text when update has a new category and no section', async () => {
		const { items } = setup();
		const made = await items.create({ category: 'tops', section: 'Bodysuits', name: 'Suit' });
		const changed = await items.update(made.id, { category: 'underwear' });
		expect(changed.category).toBe('underwear');
		expect(changed.section).toBe('Bodysuits');
		const again = await items.update(made.id, { section: 'socks' });
		expect(again.section).toBe('Socks');
	});

	it('removes tag rows that no item uses', async () => {
		const { db, items } = setup();
		const made = await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			tags: ['a', 'b']
		});
		const other = await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee 2',
			tags: ['b']
		});
		expect(db.select().from(schema.tag).all()).toHaveLength(2);
		await items.update(made.id, { tags: [] });
		expect(
			db
				.select()
				.from(schema.tag)
				.all()
				.map((row) => row.name)
		).toEqual(['b']);
		await items.update(other.id, { tags: [] });
		expect(db.select().from(schema.tag).all()).toEqual([]);
	});

	it('gives photos with the primary first, then oldest first', async () => {
		const { db, items } = setup();
		const made = await items.create({ category: 'shoes', section: 'Boots', name: 'Boots' });
		const row = (id: string, createdAt: string, isPrimary = false) => ({
			id,
			itemId: made.id,
			originalPath: `${id}/o`,
			thumbPath: `${id}/t`,
			mcpPath: `${id}/m`,
			isPrimary,
			createdAt
		});
		db.insert(schema.photo)
			.values([
				row('P3', '2026-01-03T00:00:00.000Z'),
				row('P1', '2026-01-01T00:00:00.000Z'),
				row('P4', '2026-01-04T00:00:00.000Z', true),
				row('P2', '2026-01-01T00:00:00.000Z')
			])
			.run();
		const detail = await items.get(made.id);
		expect(detail?.photos.map((entry) => entry.id)).toEqual(['P4', 'P1', 'P2', 'P3']);
		expect(detail?.primaryPhotoId).toBe('P4');
		expect(detail?.photos[0]).toEqual({
			id: 'P4',
			itemId: made.id,
			isPrimary: true,
			hasCutout: false,
			createdAt: '2026-01-04T00:00:00.000Z'
		});
	});

	it('search gives the right primaryPhotoId', async () => {
		const { db, items } = setup();
		const a = await items.create({ category: 'tops', section: 'T-shirts', name: 'A' });
		const b = await items.create({ category: 'tops', section: 'T-shirts', name: 'B' });
		const c = await items.create({ category: 'tops', section: 'T-shirts', name: 'C' });
		const row = (id: string, itemId: string, isPrimary: boolean) => ({
			id,
			itemId,
			originalPath: 'o',
			thumbPath: 't',
			mcpPath: 'm',
			isPrimary,
			createdAt: '2026-01-01T00:00:00.000Z'
		});
		db.insert(schema.photo)
			.values([row('PA1', a.id, false), row('PA2', a.id, true), row('PB1', b.id, true)])
			.run();
		const found = await items.search();
		expect(found.map((entry) => [entry.id, entry.primaryPhotoId])).toEqual([
			[a.id, 'PA2'],
			[b.id, 'PB1'],
			[c.id, null]
		]);
		expect(found[0]).not.toHaveProperty('photos');
	});

	it('count equals the length of search with a high limit', async () => {
		const { items } = setup();
		for (let i = 0; i < 12; i++) {
			await items.create({
				category: i % 2 ? 'tops' : 'bottoms',
				section: i % 3 ? 'T-shirts' : 'Jeans',
				name: `Piece ${i}`,
				color: i % 4 ? 'blue' : 'red',
				tags: i % 5 ? ['x'] : []
			});
		}
		const archived = await items.create({ category: 'tops', section: 'T-shirts', name: 'Old' });
		await items.archive(archived.id);
		for (const filters of [
			{ category: 'tops' as const },
			{ color: 'RED', includeArchived: true },
			{ text: 'piece 1', tag: 'x' }
		]) {
			const found = await items.search({ ...filters, limit: 500 });
			expect(found.length).toBeGreaterThan(0);
			expect(await items.count(filters)).toBe(found.length);
		}
	});

	it('gives different ids to items made in the same millisecond', async () => {
		const { items } = setup();
		const made = await Promise.all(
			Array.from({ length: 20 }, (_, i) =>
				items.create({ category: 'tops', section: 'T-shirts', name: `Tee ${i}` })
			)
		);
		expect(new Set(made.map((entry) => entry.id)).size).toBe(20);
	});

	it('getMany works with more than 500 ids', async () => {
		const { db, items } = setup();
		const now = '2026-01-01T00:00:00.000Z';
		const ids = Array.from({ length: 600 }, (_, i) => `ID${String(i).padStart(4, '0')}`);
		db.insert(schema.item)
			.values(
				ids.map((id) => ({
					id,
					ownerId: 'owner-a',
					groupId: id,
					category: 'tops' as const,
					section: 'T-shirts',
					name: id,
					createdAt: now,
					updatedAt: now
				}))
			)
			.run();
		const found = await items.getMany([...ids].reverse());
		expect(found.map((entry) => entry.id)).toEqual([...ids].reverse());
	});

	it('update sets a later updatedAt, also when the clock stands still', async () => {
		const { items } = setup();
		const made = await items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
		let last = made.updatedAt;
		for (let i = 0; i < 5; i++) {
			const changed = await items.update(made.id, { notes: `n${i}` });
			expect(changed.updatedAt > last).toBe(true);
			last = changed.updatedAt;
		}
	});
});

describe('quantity, unit and field hints', () => {
	it('picks the unit from the section when none is given, and keeps a given one', async () => {
		const { items } = setup();
		const socks = await items.create({
			category: 'underwear',
			section: 'Socks',
			name: 'Crew socks',
			quantity: 6
		});
		expect(socks).toMatchObject({ quantity: 6, unit: 'pair' });
		const tee = await items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
		expect(tee).toMatchObject({ quantity: 1, unit: 'each' });
		const pack = await items.create({
			category: 'underwear',
			section: 'Socks',
			name: 'Ankle socks',
			unit: 'pack'
		});
		expect(pack.unit).toBe('pack');
		expect(await items.update(tee.id, { quantity: 3, unit: 'set' })).toMatchObject({
			quantity: 3,
			unit: 'set'
		});
	});

	it('lists brands, sizes and fits in use once each, A to Z, without archived items', async () => {
		const { items } = setup();
		await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'A',
			brand: 'Uniqlo',
			size: 'M',
			fit: 'Boxy'
		});
		await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'B',
			brand: 'uniqlo',
			size: 'L'
		});
		await items.create({ category: 'tops', section: 'T-shirts', name: 'C', brand: 'Aritzia' });
		const old = await items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'D',
			brand: 'Gone'
		});
		await items.archive(old.id);
		expect(await items.listFieldValues()).toEqual({
			brands: ['Aritzia', 'Uniqlo'],
			sizes: ['L', 'M'],
			fits: ['Boxy']
		});
	});

	it('a user sees only their own items, tags and photos', async () => {
		const db = createTestDb();
		const a = createItemService(db, 'owner-a');
		const b = createItemService(db, 'owner-b');
		const mine = await a.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee A',
			tags: ['work']
		});
		const theirs = await b.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee B',
			tags: ['work']
		});
		expect((await a.search()).map((entry) => entry.id)).toEqual([mine.id]);
		expect(await a.get(theirs.id)).toBeNull();
		expect(await a.getMany([mine.id, theirs.id])).toHaveLength(1);
		await expect(a.update(theirs.id, { name: 'Taken' })).rejects.toBeInstanceOf(NotFoundError);
		await expect(a.archive(theirs.id)).rejects.toBeInstanceOf(NotFoundError);
		await expect(a.joinGroup(mine.id, theirs.id)).rejects.toBeInstanceOf(NotFoundError);
		await expect(a.addVariant(theirs.id, {})).rejects.toBeInstanceOf(NotFoundError);
		expect(await a.listTags()).toEqual([{ name: 'work', count: 1 }]);
		expect((await a.listSections())[0].count).toBe(1);
		// Each user has their own tag rows. Removing A's tag keeps B's.
		await a.update(mine.id, { tags: [] });
		expect(await b.listTags()).toEqual([{ name: 'work', count: 1 }]);
	});

	it('adoptUnowned gives items with no owner to a user and merges their tags', async () => {
		const db = createTestDb();
		const now = '2026-01-01T00:00:00.000Z';
		db.insert(schema.item)
			.values({
				id: 'OLD1',
				groupId: 'OLD1',
				category: 'tops',
				section: 'T-shirts',
				name: 'Old',
				createdAt: now,
				updatedAt: now
			})
			.run();
		const [oldTag] = db.insert(schema.tag).values({ name: 'work' }).returning().all();
		db.insert(schema.itemTag).values({ itemId: 'OLD1', tagId: oldTag.id }).run();
		const a = createItemService(db, 'owner-a');
		await a.create({ category: 'tops', section: 'T-shirts', name: 'New', tags: ['work'] });
		expect(adoptUnowned(db, 'owner-a')).toBe(1);
		expect(await a.listTags()).toEqual([{ name: 'work', count: 2 }]);
		expect(adoptUnowned(db, 'owner-a')).toBe(0);
	});
});
