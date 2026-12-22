// The contract tests of the location service, and of the location and wear fields of the item
// and profile services. Every implementation must pass them: the fake (fakes.test.ts) and the
// real services (locations.test.ts).
//
// The tests use only the LocationService, ItemService and ProfileService interfaces.

import { beforeEach, describe, expect, it } from 'vitest';
import type { ItemCreate, ItemFilters } from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import type { ItemService } from '../items';
import type { LocationService } from '../locations';
import type { ProfileService } from '../profile';

export interface LocationServices {
	items: ItemService;
	locations: LocationService;
	profile: ProfileService;
}

// The local date (YYYY-MM-DD), in the time zone of the server (TZ) or the browser.
const today = () => new Date().toLocaleDateString('en-CA');

export function describeLocationServiceContract(
	name: string,
	makeServices: () => LocationServices
): void {
	describe(`LocationService contract: ${name}`, () => {
		let items: ItemService;
		let locations: LocationService;
		let profile: ProfileService;
		beforeEach(() => {
			({ items, locations, profile } = makeServices());
		});

		const tee = (input: Partial<ItemCreate> = {}) =>
			items.create({ category: 'tops', section: 'T-shirts', name: 'Tee', ...input });
		const ids = async (filters: ItemFilters) =>
			(await items.search(filters)).map((item) => item.id).sort();

		describe('locations', () => {
			it('makes Closet, the default, on the first list', async () => {
				const list = await locations.list();
				expect(list).toHaveLength(1);
				expect(list[0]).toMatchObject({
					name: 'Closet',
					isDefault: true,
					sortOrder: 0,
					archivedAt: null,
					itemCount: 0
				});
				expect(await locations.list()).toEqual(list);
				expect((await locations.getDefault()).id).toBe(list[0].id);
			});

			it('makes Closet on the first create, and adds the new one at the end', async () => {
				const bin = await locations.create('  Storage bin ');
				expect(bin).toMatchObject({ name: 'Storage bin', isDefault: false, itemCount: 0 });
				expect((await locations.list()).map((entry) => entry.name)).toEqual([
					'Closet',
					'Storage bin'
				]);
			});

			it('refuses a name that is empty, too long or taken, ignoring case', async () => {
				await locations.create('Dresser');
				await expect(locations.create('dresser')).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.create('CLOSET')).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.create('   ')).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.create('x'.repeat(61))).rejects.toBeInstanceOf(ValidationError);
				const issue = await locations.create('').catch((error: ValidationError) => error);
				expect((issue as ValidationError).issues[0].path).toBe('name');
			});

			it('renames, and the items follow', async () => {
				const bin = await locations.create('Bin');
				const item = await tee({ locationId: bin.id });
				const renamed = await locations.rename(bin.id, 'Under-bed bin');
				expect(renamed).toMatchObject({ id: bin.id, name: 'Under-bed bin', itemCount: 1 });
				expect((await items.get(item.id))?.locationId).toBe(bin.id);
				// Its own name in another case is fine.
				await expect(locations.rename(bin.id, 'UNDER-BED BIN')).resolves.toMatchObject({
					name: 'UNDER-BED BIN'
				});
				await expect(locations.rename(bin.id, 'closet')).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.rename('nope', 'X')).rejects.toBeInstanceOf(NotFoundError);
			});

			it('reorders, and refuses a list that is not every location one time', async () => {
				const closet = await locations.getDefault();
				const a = await locations.create('A');
				const b = await locations.create('B');
				const list = await locations.reorder([b.id, closet.id, a.id]);
				expect(list.map((entry) => entry.name)).toEqual(['B', 'Closet', 'A']);
				expect((await locations.list()).map((entry) => entry.name)).toEqual(['B', 'Closet', 'A']);
				await expect(locations.reorder([b.id, a.id])).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.reorder([b.id, b.id, a.id])).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.reorder([b.id, a.id, 'nope'])).rejects.toBeInstanceOf(
					ValidationError
				);
			});

			it('sets the default, and new items go there', async () => {
				const closet = await locations.getDefault();
				const cabin = await locations.create('Cabin');
				expect(await locations.setDefault(cabin.id)).toMatchObject({ isDefault: true });
				const list = await locations.list();
				expect(list.filter((entry) => entry.isDefault).map((entry) => entry.id)).toEqual([
					cabin.id
				]);
				expect((await locations.get(closet.id))?.isDefault).toBe(false);
				expect((await tee()).locationId).toBe(cabin.id);
				await expect(locations.setDefault('nope')).rejects.toBeInstanceOf(NotFoundError);
			});

			it('archives with a move, archived items too, and counts only live items', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				const one = await tee({ locationId: bin.id });
				const two = await tee({ locationId: bin.id });
				await items.archive(two.id);
				expect((await locations.get(bin.id))?.itemCount).toBe(1);
				const result = await locations.archive(bin.id, closet.id);
				expect(result.moved).toBe(2);
				expect(result.location).toMatchObject({ id: bin.id, itemCount: 0 });
				expect(result.location.archivedAt).not.toBeNull();
				expect((await items.get(one.id))?.locationId).toBe(closet.id);
				expect((await items.get(two.id))?.locationId).toBe(closet.id);
				expect((await locations.list()).map((entry) => entry.name)).toEqual(['Closet']);
				const all = await locations.list({ includeArchived: true });
				expect(all.map((entry) => entry.name)).toEqual(['Closet', 'Bin']);
				expect(all[0].itemCount).toBe(1);
				// The name is free again.
				await expect(locations.create('bin')).resolves.toMatchObject({ name: 'bin' });
				// An archived location takes no items.
				await expect(tee({ locationId: bin.id })).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.rename(bin.id, 'X')).rejects.toBeInstanceOf(NotFoundError);
			});

			it('refuses to archive the default, or to move to itself or an unknown place', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				await expect(locations.archive(closet.id, bin.id)).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.archive(bin.id, bin.id)).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.archive(bin.id, 'nope')).rejects.toBeInstanceOf(ValidationError);
				await expect(locations.archive('nope', closet.id)).rejects.toBeInstanceOf(NotFoundError);
				expect(await locations.list()).toHaveLength(2);
			});

			it('clears the current location when it is archived', async () => {
				const closet = await locations.getDefault();
				const cabin = await locations.create('Cabin');
				await profile.update({ currentLocationId: cabin.id });
				expect((await profile.get()).currentLocationId).toBe(cabin.id);
				await locations.archive(cabin.id, closet.id);
				expect((await profile.get()).currentLocationId).toBeNull();
			});

			it('gives null for an unknown id', async () => {
				expect(await locations.get('nope')).toBeNull();
			});
		});

		describe('items in locations', () => {
			it('puts a new item in the default, or in the location it names', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				expect((await tee()).locationId).toBe(closet.id);
				expect((await tee({ locationId: bin.id })).locationId).toBe(bin.id);
				await expect(tee({ locationId: 'nope' })).rejects.toBeInstanceOf(ValidationError);
				expect((await locations.get(bin.id))?.itemCount).toBe(1);
			});

			it('gives a new variant the location of its base, unless it names one', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				const base = await tee({ locationId: bin.id });
				expect((await items.addVariant(base.id, { color: 'black' })).locationId).toBe(bin.id);
				const other = await items.addVariant(base.id, { color: 'white', locationId: closet.id });
				expect(other.locationId).toBe(closet.id);
				// The location is per variant: the base stays.
				expect((await items.get(base.id))?.locationId).toBe(bin.id);
			});

			it('moves an item with update, and checks the location', async () => {
				const bin = await locations.create('Bin');
				const item = await tee();
				expect((await items.update(item.id, { locationId: bin.id })).locationId).toBe(bin.id);
				await expect(items.update(item.id, { locationId: 'nope' })).rejects.toBeInstanceOf(
					ValidationError
				);
			});

			it('filters by one location or a list', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				const cabin = await locations.create('Cabin');
				const a = await tee({ name: 'A' });
				const b = await tee({ name: 'B', locationId: bin.id });
				const c = await tee({ name: 'C', locationId: cabin.id });
				expect(await ids({ locationId: closet.id })).toEqual([a.id]);
				expect(await ids({ locationId: [bin.id, cabin.id] })).toEqual([b.id, c.id].sort());
				expect(await ids({})).toHaveLength(3);
				expect(await items.count({ locationId: bin.id })).toBe(1);
			});

			it('does not match the location name in a text search', async () => {
				const bin = await locations.create('Storage bin');
				await tee({ locationId: bin.id });
				expect(await ids({ text: 'storage' })).toEqual([]);
			});

			it('filters the variants of a group by location', async () => {
				const bin = await locations.create('Bin');
				const base = await tee({ color: 'black' });
				const other = await items.addVariant(base.id, { color: 'white', locationId: bin.id });
				const groups = await items.searchGroups({ locationId: bin.id });
				expect(groups).toHaveLength(1);
				expect(groups[0].variants.map((item) => item.id)).toEqual([other.id]);
				expect(await items.countGroups({ locationId: bin.id })).toBe(1);
			});
		});

		describe('wear', () => {
			it('starts clean, dirty sets the last worn date and clean keeps it', async () => {
				const item = await tee();
				expect(item).toMatchObject({ wear: 'clean', lastWornAt: null });
				const cleanAgain = await items.update(item.id, { wear: 'clean' });
				expect(cleanAgain).toMatchObject({ wear: 'clean', lastWornAt: null });
				const dirty = await items.update(item.id, { wear: 'dirty' });
				expect(dirty).toMatchObject({ wear: 'dirty', lastWornAt: today() });
				const clean = await items.update(item.id, { wear: 'clean' });
				expect(clean).toMatchObject({ wear: 'clean', lastWornAt: today() });
				const other = await tee({ wear: 'Dirty' });
				expect(other).toMatchObject({ wear: 'dirty', lastWornAt: today() });
				await expect(tee({ wear: 'muddy' })).rejects.toBeInstanceOf(ValidationError);
			});

			it('takes "worn" as another word for dirty in every write and in the filter', async () => {
				const made = await tee({ wear: 'worn' });
				expect(made).toMatchObject({ wear: 'dirty', lastWornAt: today() });
				const item = await tee();
				expect(await items.update(item.id, { wear: ' Worn ' })).toMatchObject({
					wear: 'dirty',
					lastWornAt: today()
				});
				const variant = await items.addVariant(item.id, { color: 'white', wear: 'worn' });
				expect(variant.wear).toBe('dirty');
				const bulk = await tee();
				expect(await items.bulkUpdate([bulk.id], { wear: 'worn' })).toBe(1);
				expect((await items.get(bulk.id))?.wear).toBe('dirty');
				const all = [made.id, item.id, variant.id, bulk.id].sort();
				expect(await ids({ wear: 'worn' })).toEqual(all);
				expect(await ids({ wear: ['worn', 'dirty'] })).toEqual(all);
				expect(await items.count({ wear: ['dirty'] })).toBe(4);
			});

			it('filters by wear and by location at the variant level', async () => {
				const base = await tee({ color: 'black' });
				const dirty = await items.addVariant(base.id, { color: 'white', wear: 'dirty' });
				const other = await tee({ name: 'Other' });
				expect(await ids({ wear: ['dirty'] })).toEqual([dirty.id]);
				expect(await ids({ wear: 'clean' })).toEqual([base.id, other.id].sort());
				expect(await ids({ wear: ['clean', 'dirty'] })).toEqual(
					[base.id, dirty.id, other.id].sort()
				);
				expect(await items.count({ wear: ['dirty'] })).toBe(1);
				const groups = await items.searchGroups({ wear: ['dirty'] });
				expect(groups.map((group) => group.variants.map((item) => item.id))).toEqual([[dirty.id]]);
				await expect(items.search({ wear: 'muddy' })).rejects.toBeInstanceOf(ValidationError);
			});

			it('marks the dirty items of one location clean, and leaves the rest', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				const a = await tee({ wear: 'dirty' });
				const b = await tee({ wear: 'dirty', locationId: bin.id });
				const c = await tee();
				const d = await tee({ wear: 'dirty' });
				await items.archive(d.id);
				expect(await items.markClean(closet.id)).toBe(1);
				expect(await items.get(a.id)).toMatchObject({ wear: 'clean', lastWornAt: today() });
				expect((await items.get(b.id))?.wear).toBe('dirty');
				expect(await items.get(c.id)).toMatchObject({ wear: 'clean', lastWornAt: null });
				expect((await items.get(d.id))?.wear).toBe('dirty');
				expect(await items.markClean(closet.id)).toBe(0);
				await expect(items.markClean('nope')).rejects.toBeInstanceOf(NotFoundError);
			});

			it('with no location, marks every dirty item clean, but not an archived one', async () => {
				const bin = await locations.create('Bin');
				const a = await tee({ wear: 'dirty' });
				const b = await tee({ wear: 'dirty', locationId: bin.id });
				const c = await tee();
				const d = await tee({ wear: 'dirty' });
				await items.archive(d.id);
				expect(await items.markClean()).toBe(2);
				expect(await items.get(a.id)).toMatchObject({ wear: 'clean', lastWornAt: today() });
				expect(await items.get(b.id)).toMatchObject({ wear: 'clean', lastWornAt: today() });
				expect((await items.get(c.id))?.wear).toBe('clean');
				expect((await items.get(d.id))?.wear).toBe('dirty');
				expect(await items.count({ wear: ['dirty'] })).toBe(0);
				expect(await items.markClean()).toBe(0);
			});
		});

		describe('bulkUpdate', () => {
			it('moves and marks many items at once', async () => {
				const bin = await locations.create('Bin');
				const a = await tee();
				const b = await tee();
				const c = await tee();
				expect(await items.bulkUpdate([a.id, b.id, a.id], { locationId: bin.id })).toBe(2);
				expect(await ids({ locationId: bin.id })).toEqual([a.id, b.id].sort());
				expect(await items.bulkUpdate([b.id, c.id], { wear: 'dirty' })).toBe(2);
				expect(await items.get(c.id)).toMatchObject({ wear: 'dirty', lastWornAt: today() });
				expect(await items.bulkUpdate([], { wear: 'clean' })).toBe(0);
			});

			it('changes nothing when one id is unknown, or the patch is not valid', async () => {
				const closet = await locations.getDefault();
				const bin = await locations.create('Bin');
				const a = await tee();
				await expect(
					items.bulkUpdate([a.id, 'nope'], { locationId: bin.id, wear: 'dirty' })
				).rejects.toBeInstanceOf(NotFoundError);
				expect(await items.get(a.id)).toMatchObject({ locationId: closet.id, wear: 'clean' });
				await expect(items.bulkUpdate([a.id], { locationId: 'nope' })).rejects.toBeInstanceOf(
					ValidationError
				);
				await expect(items.bulkUpdate([a.id], {})).rejects.toBeInstanceOf(ValidationError);
				expect((await items.get(a.id))?.locationId).toBe(closet.id);
			});
		});

		describe('current location', () => {
			it('sets, reads and clears it, and checks it', async () => {
				const cabin = await locations.create('Cabin');
				const result = await profile.update({ currentLocationId: cabin.id });
				expect(result.profile.currentLocationId).toBe(cabin.id);
				// Another change keeps it.
				await profile.update({ lengthUnit: 'cm' });
				expect((await profile.get()).currentLocationId).toBe(cabin.id);
				await expect(profile.update({ currentLocationId: 'nope' })).rejects.toBeInstanceOf(
					ValidationError
				);
				expect((await profile.get()).currentLocationId).toBe(cabin.id);
				await profile.update({ currentLocationId: null });
				expect((await profile.get()).currentLocationId).toBeNull();
			});
		});
	});
}
