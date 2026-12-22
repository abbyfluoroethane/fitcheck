import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../server/testing/fakes';
import type { Item } from '../shared/types';
import { TINY_JPEG } from '../server/testing/fakes';
import {
	activeFilterCount,
	activeFilters,
	clearFilters,
	closetCrumbs,
	closetEmpty,
	closetTitle,
	closetUrl,
	closetView,
	fitStatusFilter,
	groupByCategory,
	groupBySection,
	hasFilters,
	itemAndStyleCount,
	itemCount,
	moreFilterCount,
	parseClosetState,
	styleFilterFields,
	titleLocation,
	withStyle
} from './filters';
import { CLOSET_LIMIT, loadCloset } from './load';

const parse = (query: string) => parseClosetState(new URLSearchParams(query));
const closetAt = (query: string) => new URL(`http://localhost/closet?${query}`);

describe('fit status in the closet', () => {
	it('hides the outgrown items unless asked, or unless a fit status is picked', () => {
		expect(fitStatusFilter(parse(''))).toEqual(['wearable', 'unknown']);
		expect(fitStatusFilter(parse('outgrown=1'))).toBeUndefined();
		expect(fitStatusFilter(parse('fitStatus=too_small'))).toEqual(['too_small']);
	});

	it('writes the fit status to the URL and shows it as filters', () => {
		const state = parse('fitStatus=fits&fitStatus=snug');
		expect(closetUrl(state)).toBe('/closet?fitStatus=snug&fitStatus=fits');
		expect(closetUrl(parse('outgrown=1'))).toBe('/closet?outgrown=1');
		expect(activeFilters(state).map((f) => f.label)).toEqual(['Sizing: Snug, Fits']);
		expect(activeFilters(parse('outgrown=1')).map((f) => f.label)).toEqual(['Show outgrown']);
		expect(clearFilters(parse('fitStatus=fits&outgrown=1'))).toMatchObject({
			fitStatus: [],
			outgrown: false
		});
		expect(moreFilterCount(state)).toBe(1);
	});

	it('loads only what fits now by default, and counts the hidden outgrown items', async () => {
		const services = createFakeServices();
		await services.profile.update({ currentSizes: { womens: 'XL' } });
		const make = (name: string, size: string) =>
			services.items.create({
				category: 'tops',
				section: 'T-shirts',
				name,
				sizeSystem: 'womens',
				size
			});
		await make('Small tee', 'M');
		await make('Fit tee', 'XL');
		await services.items.create({ category: 'tops', section: 'T-shirts', name: 'No size tee' });
		const names = async (query: string) => {
			const data = await loadCloset(services, closetAt(query));
			return { names: data.items.map((i) => i.name).sort(), outgrown: data.outgrownCount };
		};
		expect(await names('')).toEqual({ names: ['Fit tee', 'No size tee'], outgrown: 1 });
		expect(await names('outgrown=1')).toEqual({
			names: ['Fit tee', 'No size tee', 'Small tee'],
			outgrown: 0
		});
		expect(await names('fitStatus=too_small')).toEqual({ names: ['Small tee'], outgrown: 0 });
	});

	it('says no match, not an empty closet, when only outgrown items are hidden', () => {
		expect(closetEmpty(parse(''), 0, 3)).toBe('no-match');
		expect(closetEmpty(parse(''), 0, 0)).toBe('catalog');
	});
});

describe('parseClosetState', () => {
	it('uses all categories and no filters for an empty URL', () => {
		expect(parse('')).toEqual({
			category: null,
			section: null,
			color: null,
			sizeSystem: null,
			size: null,
			tag: null,
			status: null,
			style: {},
			fitStatus: [],
			outgrown: false,
			location: [],
			dirty: false,
			noPhoto: false,
			q: null,
			archived: false
		});
	});

	it('reads every parameter', () => {
		expect(
			parse(
				'category=shoes&section=Boots&color=black&sizeSystem=womens_shoe&size=13.5&tag=Warm&status=love&fitStatus=too_big&fitStatus=Snug,banana&outgrown=1&location=loc1&location=loc2&wear=dirty&photo=none&q=suede&archived=1'
			)
		).toEqual({
			category: 'shoes',
			section: 'Boots',
			color: 'black',
			sizeSystem: 'womens_shoe',
			size: '13.5',
			tag: 'warm',
			status: 'love',
			style: {},
			fitStatus: ['snug', 'too_big'],
			outgrown: true,
			location: ['loc1', 'loc2'],
			dirty: true,
			noPhoto: true,
			q: 'suede',
			archived: true
		});
	});

	it('falls back to defaults for bad values', () => {
		expect(
			parse(
				'category=hats&status=great&archived=yes&photo=some&section=%20%20&tag=&q=%20&sizeSystem=kids&size=XL'
			)
		).toEqual({
			category: null,
			section: null,
			color: null,
			sizeSystem: null,
			size: null,
			tag: null,
			status: null,
			style: {},
			fitStatus: [],
			outgrown: false,
			location: [],
			dirty: false,
			noPhoto: false,
			q: null,
			archived: false
		});
	});

	it('keeps a size only when it is in the list of its system', () => {
		expect(parse('sizeSystem=unisex&size=XXL')).toMatchObject({ sizeSystem: 'unisex', size: null });
		expect(parse('sizeSystem=bra&size=38DD')).toMatchObject({ sizeSystem: 'bra', size: null });
		expect(parse('size=XL')).toMatchObject({ sizeSystem: null, size: null });
	});
});

describe('size filter', () => {
	it('shows one badge for the system and the size, and removes both', () => {
		const state = parse('sizeSystem=womens_numeric&size=22');
		const [filter] = activeFilters(state);
		expect(filter.label).toBe('Size: W 22');
		expect(filter.without).toMatchObject({ sizeSystem: null, size: null });
		expect(activeFilters(parse('sizeSystem=bra'))[0].label).toBe('Size: Bra (US)');
		expect(closetUrl(state)).toBe('/closet?sizeSystem=womens_numeric&size=22');
	});
});

describe('style filters', () => {
	it('offers the list fields of the category, and only fit with no category', () => {
		expect(styleFilterFields(null, null)).toEqual(['fit']);
		expect(styleFilterFields('bottoms', 'Jeans')).toEqual(['fit', 'cut', 'rise', 'length']);
		expect(styleFilterFields('bottoms', 'Shorts')).toEqual(['fit', 'rise', 'length']);
		expect(styleFilterFields('shoes', null)).toEqual(['heel', 'heelShape']);
		expect(styleFilterFields('accessories', null)).toEqual([]);
	});

	it('reads one parameter per value, and a comma list, in list order', () => {
		expect(parse('category=bottoms&cut=wide_leg&cut=straight').style).toEqual({
			cut: ['straight', 'wide_leg']
		});
		expect(parse('category=bottoms&cut=wide_leg,Straight&rise=high').style).toEqual({
			cut: ['straight', 'wide_leg'],
			rise: ['high']
		});
		expect(parse('category=shoes&heelShape=block').style).toEqual({ heelShape: ['block'] });
	});

	it('drops unknown values, repeats and fields the category does not offer', () => {
		expect(parse('category=bottoms&cut=baggy&cut=baggy&cut=puffy').style).toEqual({
			cut: ['baggy']
		});
		expect(parse('cut=straight&fit=relaxed').style).toEqual({ fit: ['relaxed'] });
		expect(parse('category=tops&cut=straight').style).toEqual({});
		expect(parse('category=bottoms&section=Shorts&cut=straight').style).toEqual({});
		expect(parse('category=shoes&fit=relaxed').style).toEqual({});
		expect(parse('category=bottoms&cut=').style).toEqual({});
	});

	it('writes one parameter per value and round trips', () => {
		const state = parse('category=bottoms&section=Jeans&cut=wide_leg&cut=straight&fit=relaxed');
		const url = closetUrl(state);
		expect(url).toBe(
			'/closet?category=bottoms&section=Jeans&fit=relaxed&cut=straight&cut=wide_leg'
		);
		expect(parseClosetState(new URL(url, 'http://x').searchParams)).toEqual(state);
	});

	it('drops the filters that a new category does not offer', () => {
		const state = parse('category=bottoms&cut=straight&fit=relaxed');
		expect(closetUrl({ ...state, category: 'tops' })).toBe('/closet?category=tops&fit=relaxed');
		expect(closetUrl({ ...state, category: 'shoes' })).toBe('/closet?category=shoes');
		expect(closetUrl({ ...state, category: null })).toBe('/closet?fit=relaxed');
		expect(closetUrl({ ...state, section: 'Shorts' })).toBe(
			'/closet?category=bottoms&section=Shorts&fit=relaxed'
		);
	});

	it('shows one badge per field, and removes that field only', () => {
		const state = parse('category=bottoms&cut=straight&cut=wide_leg&rise=high&color=blue');
		const filters = activeFilters(state);
		expect(filters.map((f) => f.label)).toEqual([
			'Color: Blue',
			'Cut: Straight, Wide leg',
			'Rise: High'
		]);
		const cut = filters.find((f) => f.key === 'cut')!;
		expect(cut.without.style).toEqual({ rise: ['high'] });
		expect(closetUrl(cut.without)).toBe('/closet?category=bottoms&color=blue&rise=high');
		expect(activeFilterCount(state)).toBe(3);
		expect(hasFilters(parse('fit=fitted'))).toBe(true);
		// An old link with the old key still works.
		expect(parse('fit=tight').style).toEqual({ fit: ['fitted'] });
	});

	it('sets and clears the keys of one field', () => {
		const state = parse('category=bottoms&cut=straight');
		expect(withStyle(state, 'cut', ['straight', 'flare']).style).toEqual({
			cut: ['straight', 'flare']
		});
		expect(withStyle(state, 'cut', []).style).toEqual({});
		expect(withStyle(state, 'rise', ['low']).style).toEqual({ cut: ['straight'], rise: ['low'] });
	});

	it('clearFilters clears the style filters', () => {
		const state = parse('category=bottoms&cut=straight&fit=relaxed');
		expect(clearFilters(state).style).toEqual({});
		expect(closetUrl(clearFilters(state))).toBe('/closet?category=bottoms');
	});
});

describe('closetUrl', () => {
	it('leaves out defaults', () => {
		expect(closetUrl()).toBe('/closet');
		expect(closetUrl({ category: null })).toBe('/closet');
		expect(closetUrl({ category: 'shoes' })).toBe('/closet?category=shoes');
	});

	it('round trips with parseClosetState', () => {
		const state = parse(
			'category=bottoms&section=Jeans&color=blue&tag=warm&status=donate&photo=none&q=wide&archived=1'
		);
		const url = new URL(closetUrl(state), 'http://x');
		expect(parseClosetState(url.searchParams)).toEqual(state);
	});

	it('encodes text', () => {
		expect(closetUrl({ category: 'tops', section: 'Blouses & button-ups' })).toBe(
			'/closet?category=tops&section=Blouses+%26+button-ups'
		);
	});

	it('clearFilters keeps the category', () => {
		const state = parse('category=shoes&section=Boots&q=suede&archived=1');
		expect(activeFilterCount(state)).toBe(2);
		expect(clearFilters(state)).toMatchObject({
			category: 'shoes',
			section: null,
			q: null,
			archived: false
		});
		expect(closetUrl(clearFilters(state))).toBe('/closet?category=shoes');
	});
});

describe('active filters', () => {
	it('lists each filter with the state without it', () => {
		const state = parse(
			'category=tops&section=T-shirts&color=red&tag=warm&status=rarely&photo=none&archived=1&q=x'
		);
		const filters = activeFilters(state);
		expect(filters.map((f) => f.label)).toEqual([
			'T-shirts',
			'Color: Red',
			'Tag: warm',
			'Status: Rarely worn',
			'No photo',
			'Show archived'
		]);
		expect(filters[1].without).toEqual({ ...state, color: null });
		expect(closetUrl(filters[4].without)).not.toContain('photo=');
		expect(activeFilterCount(state)).toBe(6);
	});

	it('counts the search text in hasFilters, not in the filter count', () => {
		expect(activeFilterCount(parse('q=tee'))).toBe(0);
		expect(hasFilters(parse('q=tee'))).toBe(true);
		expect(hasFilters(parse('category=tops'))).toBe(false);
	});
});

describe('closet view and empty states', () => {
	it('picks the view', () => {
		expect(closetView(parse(''))).toBe('categories');
		expect(closetView(parse('category=tops'))).toBe('sections');
		expect(closetView(parse('category=tops&status=love'))).toBe('sections');
		expect(closetView(parse('category=tops&section=T-shirts'))).toBe('flat');
		expect(closetView(parse('q=tee'))).toBe('flat');
	});

	it('says why the list is empty', () => {
		expect(closetEmpty(parse(''), 3)).toBeNull();
		expect(closetEmpty(parse(''), 0)).toBe('catalog');
		expect(closetEmpty(parse('category=shoes'), 0)).toBe('category');
		expect(closetEmpty(parse('category=shoes&q=x'), 0)).toBe('no-match');
		expect(closetEmpty(parse('status=love'), 0)).toBe('no-match');
	});

	it('names the screen and counts items', () => {
		expect(closetTitle(parse(''))).toBe('Closet');
		expect(closetTitle(parse('category=dresses_skirts'))).toBe('Dresses and skirts');
		expect(itemCount(1)).toBe('1 item');
		expect(itemCount(0)).toBe('0 items');
		expect(itemAndStyleCount(11, 11)).toBe('11 items');
		expect(itemAndStyleCount(11, 9)).toBe('11 items · 9 styles');
		expect(itemAndStyleCount(2, 1)).toBe('2 items · 1 style');
	});

	it('counts the filters behind "More filters"', () => {
		expect(moreFilterCount(parse('category=tops&status=love&color=red'))).toBe(0);
		expect(moreFilterCount(parse('category=tops&tag=warm&photo=none&fit=oversized'))).toBe(3);
	});
});

describe('groupBySection', () => {
	const item = (id: string, section: string, category = 'bottoms') =>
		({ id, section, category }) as Item;

	it('follows the section order, then other sections A to Z', () => {
		const groups = groupBySection(
			[
				item('1', 'Zebra'),
				item('2', 'Jeans'),
				item('3', 'Apple'),
				item('4', 'Shorts'),
				item('5', 'jeans')
			],
			{ bottoms: ['Shorts', 'Jeans'] }
		);
		expect(groups.map((g) => g.section)).toEqual(['Shorts', 'Jeans', 'Apple', 'Zebra']);
		expect(groups[1].items.map((i) => i.id)).toEqual(['2', '5']);
	});

	it('puts the categories in their fixed order', () => {
		const groups = groupBySection(
			[item('1', 'Boots', 'shoes'), item('2', 'Jeans'), item('3', 'T-shirts', 'tops')],
			{}
		);
		expect(groups.map((g) => g.category)).toEqual(['tops', 'bottoms', 'shoes']);
	});

	it('gives no group for no items', () => {
		expect(groupBySection([], { bottoms: ['Jeans'] })).toEqual([]);
	});

	it('groups the sections by category with counts', () => {
		const groups = groupBySection(
			[item('1', 'Boots', 'shoes'), item('2', 'Jeans'), item('3', 'Shorts'), item('4', 'Jeans')],
			{ bottoms: ['Jeans', 'Shorts'] }
		);
		const categories = groupByCategory(groups);
		expect(categories.map((c) => [c.category, c.count, c.sections.length])).toEqual([
			['bottoms', 3, 2],
			['shoes', 1, 1]
		]);
	});
});

describe('loadCloset', () => {
	async function setup() {
		const services = createFakeServices();
		const make = (name: string, extra: Record<string, unknown> = {}) =>
			services.items.create({ category: 'bottoms', section: 'Jeans', name, ...extra });
		await make('Blue jeans', { color: 'blue', tags: ['warm'] });
		await make('Black jeans', { color: 'black', status: 'donate' });
		await services.items.create({ category: 'bottoms', section: 'Shorts', name: 'Cut-offs' });
		await services.items.create({ category: 'tops', section: 'T-shirts', name: 'Plain tee' });
		const old = await make('Old jeans');
		await services.items.archive(old.id);
		return services;
	}
	const url = (query: string) => new URL(`http://localhost/closet?${query}`);

	it('shows all categories by default', async () => {
		const data = await loadCloset(await setup(), url(''));
		expect(data.state.category).toBeNull();
		expect(data.items).toHaveLength(4);
		expect(data.groups.map((g) => g.category)).toEqual(['tops', 'bottoms', 'bottoms']);
		expect(data.sections).toEqual([]);
	});

	it('searches with the q parameter', async () => {
		const data = await loadCloset(await setup(), url('q=tee'));
		expect(data.items.map((i) => i.name)).toEqual(['Plain tee']);
	});

	it('groups a category by section in the default order', async () => {
		const data = await loadCloset(await setup(), url('category=bottoms'));
		expect(data.groups.map((g) => g.section)).toEqual(['Jeans', 'Shorts']);
		expect(data.items).toHaveLength(3);
		expect(data.sections.map((s) => s.section)).toContain('Jeans');
	});

	it('applies the filters', async () => {
		const services = await setup();
		expect((await loadCloset(services, url('category=bottoms&section=Shorts'))).items).toHaveLength(
			1
		);
		expect((await loadCloset(services, url('category=bottoms&color=blue'))).items).toHaveLength(1);
		expect((await loadCloset(services, url('category=bottoms&tag=warm'))).items).toHaveLength(1);
		expect(
			(await loadCloset(services, url('category=bottoms&status=donate'))).items.map((i) => i.name)
		).toEqual(['Black jeans']);
	});

	it('hides archived items unless asked', async () => {
		const services = await setup();
		const some = await loadCloset(services, url('category=bottoms'));
		expect(some.items).toHaveLength(3);
		expect(some.archivedCount).toBe(1);
		const all = await loadCloset(services, url('category=bottoms&archived=1'));
		expect(all.items).toHaveLength(4);
		expect(all.archivedCount).toBe(1);
		expect((await loadCloset(services, url('category=tops'))).archivedCount).toBe(0);
	});

	it('shows only items with no photo', async () => {
		const services = await setup();
		const [first] = await services.items.search({ text: 'Blue jeans' });
		await services.photos.save(first.id, TINY_JPEG);
		const data = await loadCloset(services, url('category=bottoms&photo=none'));
		expect(data.items.map((i) => i.name).sort()).toEqual(['Black jeans', 'Cut-offs']);
	});

	it('cuts the list at the limit and says so', async () => {
		const services = createFakeServices();
		for (let i = 0; i <= CLOSET_LIMIT; i++)
			await services.items.create({ category: 'tops', section: 'T-shirts', name: `Tee ${i}` });
		const all = await loadCloset(services, url(''));
		expect(all.items).toHaveLength(CLOSET_LIMIT);
		expect(all.truncated).toBe(true);
		const bare = await loadCloset(services, url('photo=none'));
		expect(bare.items).toHaveLength(CLOSET_LIMIT);
		expect(bare.truncated).toBe(true);
		const one = await loadCloset(services, url('q=Tee%20500'));
		expect(one.truncated).toBe(false);
	});

	it('does not cut a list of exactly the limit', async () => {
		const services = createFakeServices();
		for (let i = 0; i < CLOSET_LIMIT; i++)
			await services.items.create({ category: 'tops', section: 'T-shirts', name: `Tee ${i}` });
		const all = await loadCloset(services, url(''));
		expect(all.items).toHaveLength(CLOSET_LIMIT);
		expect(all.truncated).toBe(false);
	});

	it('passes the style filters to the service', async () => {
		const services = await setup();
		const [blue] = await services.items.search({ text: 'Blue jeans' });
		const [black] = await services.items.search({ text: 'Black jeans' });
		await services.items.update(blue.id, { cut: 'straight', fit: 'relaxed' });
		await services.items.update(black.id, { cut: 'wide_leg', fit: 'fitted' });
		const names = async (query: string) =>
			(await loadCloset(services, url(query))).items.map((i) => i.name).sort();
		expect(await names('category=bottoms&cut=straight')).toEqual(['Blue jeans']);
		expect(await names('category=bottoms&cut=straight&cut=wide_leg')).toEqual([
			'Black jeans',
			'Blue jeans'
		]);
		expect(await names('category=bottoms&cut=straight&fit=fitted')).toEqual([]);
		expect(await names('fit=fitted')).toEqual(['Black jeans']);
		expect(await names('fit=tight')).toEqual(['Black jeans']);
		// A field the category does not offer is not passed on.
		expect(await names('category=tops&cut=straight')).toEqual(['Plain tee']);
	});

	it('gives the search the style filter as arrays', async () => {
		const services = createFakeServices();
		const calls: unknown[] = [];
		const search = services.items.search.bind(services.items);
		services.items.search = (filters) => {
			calls.push(filters);
			return search(filters);
		};
		await loadCloset(services, url('category=bottoms&cut=straight&cut=flare&rise=high'));
		expect(calls[0]).toMatchObject({
			category: 'bottoms',
			cut: ['straight', 'flare'],
			rise: ['high']
		});
		expect(calls[0]).not.toHaveProperty('fit');
	});

	it('gives colors and tags for the filters', async () => {
		const data = await loadCloset(await setup(), url('category=bottoms'));
		expect(data.colors).toEqual(expect.arrayContaining(['blue', 'black']));
		expect(data.tags.map((t) => t.name)).toEqual(['warm']);
	});
});

describe('location and dirty filters', () => {
	it('reads one location parameter per value', () => {
		expect(parse('location=a&location=%20b%20&location=a&location=')).toMatchObject({
			location: ['a', 'b']
		});
	});

	it('reads wear=dirty as the dirty filter', () => {
		expect(parse('wear=dirty')).toMatchObject({ dirty: true });
		expect(parse('wear=Dirty')).toMatchObject({ dirty: true });
		expect(parse('')).toMatchObject({ dirty: false });
	});

	it('does not fail on an old wear address', () => {
		// "worn" is dirty now.
		expect(parse('wear=worn')).toMatchObject({ dirty: true });
		expect(parse('wear=worn&wear=dirty')).toMatchObject({ dirty: true });
		expect(parse('wear=worn,dirty')).toMatchObject({ dirty: true });
		// Clean alone has no filter any more, so every item shows.
		expect(parse('wear=clean')).toMatchObject({ dirty: false });
		// Clean with dirty, or with worn, was every state: no filter.
		expect(parse('wear=clean&wear=dirty')).toMatchObject({ dirty: false });
		expect(parse('wear=clean&wear=worn')).toMatchObject({ dirty: false });
		expect(parse('wear=muddy')).toMatchObject({ dirty: false });
		expect(closetUrl(parse('wear=clean&wear=muddy'))).toBe('/closet');
		expect(closetUrl(parse('wear=worn'))).toBe('/closet?wear=dirty');
	});

	it('writes one parameter per location, wear=dirty, and round trips', () => {
		const state = parse('category=tops&location=loc2&location=loc1&wear=dirty');
		const url = closetUrl(state);
		expect(url).toBe('/closet?category=tops&location=loc2&location=loc1&wear=dirty');
		expect(parseClosetState(new URL(url, 'http://x').searchParams)).toEqual(state);
		expect(closetUrl({ location: ['loc1'] })).toBe('/closet?location=loc1');
		expect(closetUrl({ dirty: true })).toBe('/closet?wear=dirty');
	});

	it('shows badges with the location names, and clears both', () => {
		const state = parse('location=a&location=b&wear=dirty');
		const locations = [
			{ id: 'a', name: 'Dresser' },
			{ id: 'b', name: 'Storage bin' }
		];
		const filters = activeFilters(state, locations);
		expect(filters.map((f) => f.label)).toEqual(['Location: Dresser, Storage bin', 'Dirty']);
		expect(filters[1].without.dirty).toBe(false);
		expect(filters[0].without.location).toEqual([]);
		expect(activeFilters(parse('location=x'))[0].label).toBe('Location: Unknown');
		expect(moreFilterCount(state)).toBe(1);
		expect(clearFilters(state)).toMatchObject({ location: [], dirty: false });
	});

	it('passes the filters to the service and drops an unknown location', async () => {
		const services = createFakeServices();
		const closet = (await services.locations.list())[0];
		const bin = await services.locations.create('Storage bin');
		const tee = await services.items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
		const coat = await services.items.create({
			category: 'outerwear',
			section: 'Coats',
			name: 'Coat',
			locationId: bin.id,
			wear: 'dirty'
		});
		await services.items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Worn tee',
			locationId: bin.id,
			wear: 'worn'
		});
		const clean = await services.items.create({
			category: 'tops',
			section: 'T-shirts',
			name: 'Clean tee',
			locationId: bin.id
		});
		const names = async (query: string) =>
			(await loadCloset(services, closetAt(query))).items.map((item) => item.name).sort();

		expect(await names('')).toEqual(['Clean tee', 'Coat', 'Tee', 'Worn tee']);
		expect(await names(`location=${closet.id}`)).toEqual([tee.name]);
		// "worn" is another word for dirty, so the worn tee is dirty.
		expect(await names(`location=${bin.id}&wear=dirty`)).toEqual([coat.name, 'Worn tee']);
		expect(await names('wear=dirty')).toEqual([coat.name, 'Worn tee']);
		// An old address with wear=clean or wear=worn still loads.
		expect(await names(`location=${bin.id}&wear=clean`)).toEqual([
			clean.name,
			coat.name,
			'Worn tee'
		]);
		expect(await names('wear=worn')).toEqual([coat.name, 'Worn tee']);

		const unknown = await loadCloset(services, closetAt('location=nope'));
		expect(unknown.state.location).toEqual([]);
		expect(unknown.items).toHaveLength(4);
		expect(unknown.locations.map((entry) => entry.name)).toEqual(['Closet', 'Storage bin']);
	});
});

describe('the title of the closet of one location', () => {
	const closet = { id: 'a', name: 'Closet' };
	const cabin = { id: 'b', name: 'Cabin' };

	it('is the name of the location when exactly one of many is filtered', () => {
		expect(titleLocation(parse('location=b'), [closet, cabin])).toEqual(cabin);
		expect(closetTitle(parse('location=b'), [closet, cabin])).toBe('Cabin');
		expect(closetCrumbs(parse('location=b'), [closet, cabin])).toEqual([{ label: 'Cabin' }]);
	});

	it('keeps the category as the title, under the location', () => {
		const state = parse('location=b&category=tops');
		expect(closetTitle(state, [closet, cabin])).toBe('Tops');
		expect(closetCrumbs(state, [closet, cabin])).toEqual([
			{ label: 'Cabin', href: '/closet?location=b' },
			{ label: 'Tops' }
		]);
	});

	it('stays "Closet" with no location, with two, or with an unknown one', () => {
		for (const query of ['', 'location=a&location=b', 'location=x']) {
			expect(titleLocation(parse(query), [closet, cabin])).toBeNull();
			expect(closetTitle(parse(query), [closet, cabin])).toBe('Closet');
			expect(closetCrumbs(parse(query), [closet, cabin])).toEqual([{ label: 'Closet' }]);
		}
		expect(closetCrumbs(parse('category=tops'), [closet, cabin])).toEqual([
			{ label: 'Closet', href: '/closet' },
			{ label: 'Tops' }
		]);
	});

	it('stays "Closet" for a user with one location, even when it is filtered', () => {
		expect(closetTitle(parse('location=a'), [closet])).toBe('Closet');
		expect(closetCrumbs(parse('location=a'), [closet])).toEqual([{ label: 'Closet' }]);
		expect(closetTitle(parse('location=a&category=tops'), [closet])).toBe('Tops');
		expect(closetCrumbs(parse('location=a&category=tops'), [closet])).toEqual([
			{ label: 'Closet', href: '/closet' },
			{ label: 'Tops' }
		]);
	});
});
