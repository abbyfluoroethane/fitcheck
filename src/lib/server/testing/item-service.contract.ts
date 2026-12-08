// The contract tests of the item service. Every implementation must pass them:
// - the fake (src/lib/server/testing/fakes.test.ts)
// - the real service (work package A calls this from src/lib/server/items.test.ts)
//
// The tests use only the ItemService interface.

import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SECTIONS } from '../../shared/sections';
import { CATEGORIES } from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import type { ItemService } from '../items';

export function describeItemServiceContract(name: string, makeService: () => ItemService): void {
	describe(`ItemService contract: ${name}`, () => {
		let items: ItemService;
		beforeEach(() => {
			items = makeService();
		});

		const tee = () =>
			items.create({
				category: 'tops',
				section: 't-shirts',
				name: '  Band tee ',
				color: 'Black',
				colorSecondary: 'white',
				tags: ['Goth', 'summer', 'goth']
			});
		const leggings = () =>
			items.create({
				category: 'bottoms',
				section: 'Leggings',
				name: 'Fleece leggings',
				color: 'Navy'
			});

		it('create fills defaults and cleans the input', async () => {
			const item = await tee();
			expect(item.id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
			expect(item).toMatchObject({
				category: 'tops',
				section: 'T-shirts',
				name: 'Band tee',
				brand: null,
				color: 'black',
				colorSecondary: 'white',
				size: null,
				fit: null,
				status: 'ok',
				notes: '',
				acquiredOn: null,
				archivedAt: null,
				tags: ['goth', 'summer'],
				primaryPhotoId: null,
				photos: []
			});
			expect(item.createdAt).toBe(item.updatedAt);
			expect(new Date(item.createdAt).toISOString()).toBe(item.createdAt);
		});

		it('create rejects input that is not valid', async () => {
			await expect(
				items.create({ category: 'tops', section: 'T-shirts', name: '   ' })
			).rejects.toBeInstanceOf(ValidationError);
			await expect(
				// @ts-expect-error: a category that does not exist
				items.create({ category: 'hats', section: 'Caps', name: 'Cap' })
			).rejects.toBeInstanceOf(ValidationError);
			await expect(
				items.create({
					category: 'tops',
					section: 'T-shirts',
					name: 'Tee',
					acquiredOn: '2026-13-40'
				})
			).rejects.toBeInstanceOf(ValidationError);
		});

		it('get gives the item, or null for an unknown id', async () => {
			const made = await tee();
			expect(await items.get(made.id)).toEqual(made);
			expect(await items.get('01ARZ3NDEKTSV4RRFFQ69G5FAV')).toBeNull();
		});

		it('getMany keeps the order of the ids and skips unknown ids', async () => {
			const a = await tee();
			const b = await leggings();
			const found = await items.getMany([b.id, 'nope', a.id, b.id]);
			expect(found.map((item) => item.id)).toEqual([b.id, a.id]);
		});

		it('update changes only the given fields', async () => {
			const made = await tee();
			const changed = await items.update(made.id, {
				status: 'love',
				brand: 'Hanes',
				notes: 'soft'
			});
			expect(changed).toMatchObject({
				status: 'love',
				brand: 'Hanes',
				notes: 'soft',
				name: 'Band tee'
			});
			expect(changed.tags).toEqual(['goth', 'summer']);
			expect(changed.updatedAt > made.updatedAt).toBe(true);
			expect(changed.createdAt).toBe(made.createdAt);
		});

		it('update clears optional text with null or an empty string, and replaces tags', async () => {
			const made = await tee();
			const changed = await items.update(made.id, {
				colorSecondary: null,
				brand: '',
				tags: ['Work']
			});
			expect(changed.colorSecondary).toBeNull();
			expect(changed.brand).toBeNull();
			expect(changed.tags).toEqual(['work']);
			expect((await items.update(made.id, { tags: [] })).tags).toEqual([]);
		});

		it('update throws NotFoundError for an unknown id', async () => {
			await expect(items.update('nope', { name: 'x' })).rejects.toBeInstanceOf(NotFoundError);
		});

		it('archive hides the item from search, and unarchive shows it again', async () => {
			const made = await tee();
			const archived = await items.archive(made.id);
			expect(archived.archivedAt).not.toBeNull();
			expect(await items.search()).toEqual([]);
			expect((await items.search({ includeArchived: true })).map((item) => item.id)).toEqual([
				made.id
			]);
			expect((await items.get(made.id))?.archivedAt).toBe(archived.archivedAt);
			// A second archive changes nothing.
			expect((await items.archive(made.id)).archivedAt).toBe(archived.archivedAt);
			expect((await items.unarchive(made.id)).archivedAt).toBeNull();
			expect(await items.search()).toHaveLength(1);
			await expect(items.archive('nope')).rejects.toBeInstanceOf(NotFoundError);
		});

		it('search filters combine with AND and ignore case', async () => {
			const a = await tee();
			const b = await leggings();
			const c = await items.create({
				category: 'tops',
				section: 'T-shirts',
				name: 'Plain tee',
				color: 'white',
				status: 'donate',
				notes: 'Shrunk in the wash'
			});
			const ids = async (filters: Parameters<ItemService['search']>[0]) =>
				(await items.search(filters)).map((item) => item.id);

			expect(await ids({ category: 'tops' })).toEqual([a.id, c.id]);
			expect(await ids({ section: 'LEGGINGS' })).toEqual([b.id]);
			expect(await ids({ color: 'WHITE' })).toEqual([a.id, c.id]);
			expect(await ids({ color: 'white', status: 'donate' })).toEqual([c.id]);
			expect(await ids({ tag: 'Goth' })).toEqual([a.id]);
			expect(await ids({ text: 'shrunk' })).toEqual([c.id]);
			expect(await ids({ text: 'TEE' })).toEqual([a.id, c.id]);
			expect(await ids({ text: 'summer' })).toEqual([a.id]);
			expect(await ids({ text: 'navy' })).toEqual([b.id]);
			expect(await ids({ text: 'no such thing' })).toEqual([]);
		});

		it('search sorts by category, section, name, and obeys limit and offset', async () => {
			const b = await leggings();
			const z = await items.create({ category: 'tops', section: 'T-shirts', name: 'zebra tee' });
			const a = await items.create({ category: 'tops', section: 'T-shirts', name: 'Apple tee' });
			const s = await items.create({
				category: 'tops',
				section: 'Sweaters and cardigans',
				name: 'Cardigan'
			});
			const all = (await items.search()).map((item) => item.id);
			expect(all).toEqual([s.id, a.id, z.id, b.id]);
			expect((await items.search({ limit: 2 })).map((item) => item.id)).toEqual([s.id, a.id]);
			expect((await items.search({ limit: 2, offset: 3 })).map((item) => item.id)).toEqual([b.id]);
			expect(await items.count({ limit: 1 })).toBe(4);
			expect(await items.count({ category: 'tops' })).toBe(3);
			await expect(items.search({ limit: 0 })).rejects.toBeInstanceOf(ValidationError);
		});

		it('listSections gives every category and default section, with counts', async () => {
			await tee();
			await leggings();
			await items.create({ category: 'tops', section: 'Bodysuits', name: 'Black bodysuit' });
			const gone = await items.create({ category: 'tops', section: 'T-shirts', name: 'Old tee' });
			await items.archive(gone.id);

			const groups = await items.listSections();
			expect(groups.map((group) => group.category)).toEqual([...CATEGORIES]);
			const tops = groups[0];
			expect(tops.count).toBe(2);
			expect(tops.sections.map((entry) => entry.section)).toEqual([
				...DEFAULT_SECTIONS.tops,
				'Bodysuits'
			]);
			expect(tops.sections.find((entry) => entry.section === 'T-shirts')).toEqual({
				section: 'T-shirts',
				count: 1,
				isDefault: true
			});
			expect(tops.sections.at(-1)).toEqual({ section: 'Bodysuits', count: 1, isDefault: false });
			expect(groups[4].count).toBe(0);
			expect(groups[4].sections.every((entry) => entry.count === 0)).toBe(true);
		});

		it('listTags and listColors skip archived items', async () => {
			await tee();
			const other = await items.create({
				category: 'shoes',
				section: 'Boots',
				name: 'Docs',
				color: 'black',
				tags: ['goth', 'winter']
			});
			expect(await items.listTags()).toEqual([
				{ name: 'goth', count: 2 },
				{ name: 'summer', count: 1 },
				{ name: 'winter', count: 1 }
			]);
			expect((await items.listColors()).map((color) => color.toLowerCase())).toEqual([
				'black',
				'white'
			]);
			await items.archive(other.id);
			expect(await items.listTags()).toEqual([
				{ name: 'goth', count: 1 },
				{ name: 'summer', count: 1 }
			]);
		});
	});
}
