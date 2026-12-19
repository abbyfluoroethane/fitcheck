// The contract tests of the item service. Every implementation must pass them:
// - the fake (src/lib/server/testing/fakes.test.ts)
// - the real service (work package A calls this from src/lib/server/items.test.ts)
//
// The tests use only the ItemService interface.

import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SECTIONS } from '../../shared/sections';
import { CATEGORIES, type ItemCreate, type ItemFilters } from '../../shared/types';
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

		describe('variant groups', () => {
			const sweater = () =>
				items.create({
					category: 'tops',
					section: 'Sweaters and cardigans',
					name: 'Mock neck sweater',
					brand: 'Amazon Essentials',
					model: 'Lightweight Mock Neck',
					color: 'cream',
					size: 'XXL',
					status: 'love'
				});

			it('a new item is alone in its own group', async () => {
				const item = await sweater();
				expect(item.groupId).toBe(item.id);
				expect(item.model).toBe('Lightweight Mock Neck');
				expect(item.variants).toEqual([]);
			});

			it('addVariant copies the group fields and keeps its own fields', async () => {
				const base = await sweater();
				const pink = await items.addVariant(base.id, { color: 'pink', size: 'XL' });
				expect(pink).toMatchObject({
					groupId: base.groupId,
					category: 'tops',
					section: 'Sweaters and cardigans',
					name: 'Mock neck sweater',
					brand: 'Amazon Essentials',
					model: 'Lightweight Mock Neck',
					color: 'pink',
					size: 'XL',
					status: 'ok'
				});
				expect(pink.variants.map((entry) => entry.id)).toEqual([base.id]);
				const again = await items.get(base.id);
				expect(again?.variants.map((entry) => entry.id)).toEqual([pink.id]);
			});

			it('addVariant throws NotFoundError for an unknown base', async () => {
				await expect(items.addVariant('01JUNKNOWNUNKNOWNUNKNOWN00', {})).rejects.toBeInstanceOf(
					NotFoundError
				);
			});

			it('a change to a group field changes every variant', async () => {
				const base = await sweater();
				const black = await items.addVariant(base.id, { color: 'black', size: 'XL' });
				await items.update(black.id, { name: 'Mock neck', size: 'L', brand: null });
				const after = await items.get(base.id);
				expect(after).toMatchObject({
					name: 'Mock neck',
					brand: null,
					sizeSystem: 'unisex',
					size: '2XL'
				});
				expect((await items.get(black.id))?.size).toBe('L');
			});

			it('joinGroup moves an item and gives it the group fields', async () => {
				const base = await sweater();
				const loose = await items.create({
					category: 'tops',
					section: 'Long sleeves and turtlenecks',
					name: 'Black mock neck',
					color: 'black',
					size: 'XL',
					tags: ['work']
				});
				const joined = await items.joinGroup(loose.id, base.id);
				expect(joined).toMatchObject({
					groupId: base.groupId,
					section: 'Sweaters and cardigans',
					name: 'Mock neck sweater',
					brand: 'Amazon Essentials',
					color: 'black',
					size: 'XL',
					tags: ['work']
				});
				await expect(items.joinGroup(base.id, base.id)).rejects.toBeInstanceOf(ValidationError);
			});

			it('leaveGroup makes an item its own base item', async () => {
				const base = await sweater();
				const pink = await items.addVariant(base.id, { color: 'pink' });
				const left = await items.leaveGroup(base.id);
				expect(left.groupId).not.toBe(pink.groupId);
				expect(left.variants).toEqual([]);
				expect(left.name).toBe('Mock neck sweater');
				expect((await items.get(pink.id))?.variants).toEqual([]);
				const alone = await items.leaveGroup(base.id);
				expect(alone.groupId).toBe(left.groupId);
			});

			it('searchGroups returns groups with only the matching variants', async () => {
				const base = await sweater();
				await items.addVariant(base.id, { color: 'black', size: 'XL' });
				await items.addVariant(base.id, { color: 'black', size: 'XXL' });
				await leggings();
				const all = await items.searchGroups({ category: 'tops' });
				expect(all).toHaveLength(1);
				expect(all[0]).toMatchObject({ groupId: base.groupId, name: 'Mock neck sweater' });
				expect(all[0].variants.map((entry) => [entry.color, entry.size])).toEqual([
					['black', 'XL'],
					['black', '2XL'],
					['cream', '2XL']
				]);
				const black = await items.searchGroups({ color: 'black', size: 'xl' });
				expect(black[0].variants.map((entry) => entry.size)).toEqual(['XL']);
				expect(await items.countGroups()).toBe(2);
				expect(await items.countGroups({ text: 'mock neck' })).toBe(1);
				expect(await items.searchGroups({ limit: 1, offset: 1 })).toHaveLength(1);
			});
		});

		describe('sizes', () => {
			let items: ItemService;
			beforeEach(() => {
				items = makeService();
			});
			const tee = (input: Partial<ItemCreate> = {}) =>
				items.create({ category: 'tops', section: 'T-shirts', name: 'Tee', ...input });

			it('stores a system and a size in the spelling of the list', async () => {
				const item = await tee({ sizeSystem: 'womens_numeric', size: '02' });
				expect(item).toMatchObject({ sizeSystem: 'womens_numeric', size: '2', sizeWidth: null });
			});

			it('refuses a size that is not in its system, and a width on a top', async () => {
				await expect(tee({ sizeSystem: 'womens_numeric', size: 'XL' })).rejects.toBeInstanceOf(
					ValidationError
				);
				await expect(
					tee({ sizeSystem: 'unisex', size: 'XL', sizeWidth: 'wide' })
				).rejects.toBeInstanceOf(ValidationError);
			});

			it('reads a size with no system, and clears a size with a null system', async () => {
				const item = await tee({ size: "Men's XXL" });
				expect(item).toMatchObject({ sizeSystem: 'unisex', size: '2XL' });
				const cleared = await items.update(item.id, { sizeSystem: null });
				expect(cleared).toMatchObject({ sizeSystem: null, size: null, sizeWidth: null });
			});

			it('keeps the size when an update does not touch it', async () => {
				const item = await tee({ sizeSystem: 'unisex', size: 'L' });
				const renamed = await items.update(item.id, { name: 'Tee two' });
				expect(renamed).toMatchObject({ sizeSystem: 'unisex', size: 'L' });
			});

			it('filters by system and by size, in any system when none is given', async () => {
				const unisex = await tee({ sizeSystem: 'unisex', size: 'XL' });
				const womens = await tee({ sizeSystem: 'womens', size: 'XL' });
				await tee({ sizeSystem: 'womens_numeric', size: '22' });
				const ids = async (filters: Parameters<ItemService['search']>[0]) =>
					(await items.search(filters)).map((item) => item.id).sort();
				expect(await ids({ size: 'xl' })).toEqual([unisex.id, womens.id].sort());
				expect(await ids({ sizeSystem: 'womens', size: 'XL' })).toEqual([womens.id]);
				expect(await ids({ sizeSystem: 'womens_numeric' })).toHaveLength(1);
				expect(await ids({ size: 'xxl' })).toEqual([]);
			});

			it('sorts the variants of a color small to large', async () => {
				const base = await tee({ color: 'black', sizeSystem: 'unisex', size: '2XL' });
				await items.addVariant(base.id, { color: 'black', sizeSystem: 'unisex', size: 'S' });
				await items.addVariant(base.id, { color: 'black', sizeSystem: 'unisex', size: 'M' });
				const [group] = await items.searchGroups({});
				expect(group.variants.map((item) => item.size)).toEqual(['S', 'M', '2XL']);
			});
		});

		describe('style fields', () => {
			let items: ItemService;
			beforeEach(() => {
				items = makeService();
			});
			const jeans = (input: Partial<ItemCreate> = {}) =>
				items.create({ category: 'bottoms', section: 'Jeans', name: 'Jeans', ...input });

			it('stores the key of a label, and inches as a number', async () => {
				const item = await jeans({ cut: 'Wide Leg', rise: 'high rise', fit: 'Oversized' });
				expect(item).toMatchObject({ cut: 'wide_leg', rise: 'high', fit: 'oversized' });
				const shoe = await items.create({
					category: 'shoes',
					section: 'Heels',
					name: 'Pumps',
					heelHeight: '3.5 in',
					heelShape: 'Stiletto'
				});
				expect(shoe).toMatchObject({ heelHeight: 3.5, heelShape: 'stiletto', heel: 'mid' });
			});

			it('refuses a value in no list, and a number out of range, with the valid values', async () => {
				await expect(jeans({ cut: 'banana' })).rejects.toThrow(/skinny/);
				await expect(jeans({ fit: 'A bit loose at the knee' })).rejects.toBeInstanceOf(
					ValidationError
				);
				await expect(
					items.create({ category: 'shoes', section: 'Heels', name: 'X', heelHeight: 12 })
				).rejects.toBeInstanceOf(ValidationError);
			});

			it('shares the group fields with every variant, and keeps fit per variant', async () => {
				const base = await jeans({ cut: 'straight', fit: 'regular' });
				const other = await items.addVariant(base.id, { color: 'black', fit: 'relaxed' });
				expect(other).toMatchObject({ cut: 'straight', fit: 'relaxed' });
				await items.update(base.id, { cut: 'bootcut', fit: 'fitted' });
				expect(await items.get(other.id)).toMatchObject({ cut: 'bootcut', fit: 'relaxed' });
			});

			it('clears a field with null or an empty string, and leaves absent fields', async () => {
				const item = await jeans({ cut: 'straight', rise: 'mid' });
				const changed = await items.update(item.id, { cut: '', fitNotes: 'Long in the leg' });
				expect(changed).toMatchObject({ cut: null, rise: 'mid', fitNotes: 'Long in the leg' });
			});

			it('filters by style fields and finds fit notes by text', async () => {
				await jeans({ name: 'A', cut: 'straight', rise: 'high' });
				await jeans({ name: 'B', cut: 'wide_leg', rise: 'high' });
				await jeans({ name: 'C', cut: 'skinny', fitNotes: 'Snug at the calf' });
				const names = async (filters: ItemFilters) =>
					(await items.search(filters)).map((item) => item.name).sort();
				expect(await names({ cut: ['straight', 'Wide leg'], rise: 'high' })).toEqual(['A', 'B']);
				expect(await names({ text: 'calf' })).toEqual(['C']);
				await expect(items.search({ cut: 'banana' })).rejects.toBeInstanceOf(ValidationError);
			});
		});
	});
}
