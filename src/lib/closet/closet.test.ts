import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../server/testing/fakes';
import type { Item } from '../shared/types';
import { TINY_JPEG } from '../server/testing/fakes';
import {
	activeFilterCount,
	activeFilters,
	clearFilters,
	closetEmpty,
	closetTitle,
	closetUrl,
	closetView,
	groupByCategory,
	groupBySection,
	hasFilters,
	itemCount,
	parseClosetState
} from './filters';
import { CLOSET_LIMIT, loadCloset } from './load';

const parse = (query: string) => parseClosetState(new URLSearchParams(query));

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
			noPhoto: false,
			q: null,
			archived: false
		});
	});

	it('reads every parameter', () => {
		expect(
			parse(
				'category=shoes&section=Boots&color=black&sizeSystem=womens_shoe&size=13.5&tag=Warm&status=love&photo=none&q=suede&archived=1'
			)
		).toEqual({
			category: 'shoes',
			section: 'Boots',
			color: 'black',
			sizeSystem: 'womens_shoe',
			size: '13.5',
			tag: 'warm',
			status: 'love',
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
			'Rarely worn',
			'No photo',
			'With archived'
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
		expect((await loadCloset(services, url('category=bottoms'))).items).toHaveLength(3);
		const all = await loadCloset(services, url('category=bottoms&archived=1'));
		expect(all.items).toHaveLength(4);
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

	it('gives colors and tags for the filters', async () => {
		const data = await loadCloset(await setup(), url('category=bottoms'));
		expect(data.colors).toEqual(expect.arrayContaining(['blue', 'black']));
		expect(data.tags.map((t) => t.name)).toEqual(['warm']);
	});
});
