import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../server/testing/fakes';
import type { Item } from '../shared/types';
import {
	activeFilterCount,
	clearFilters,
	closetUrl,
	groupBySection,
	parseClosetState
} from './filters';
import { loadCloset } from './load';

const parse = (query: string) => parseClosetState(new URLSearchParams(query));

describe('parseClosetState', () => {
	it('uses all categories and no filters for an empty URL', () => {
		expect(parse('')).toEqual({
			category: null,
			section: null,
			color: null,
			tag: null,
			status: null,
			q: null,
			archived: false
		});
	});

	it('reads every parameter', () => {
		expect(
			parse('category=shoes&section=Boots&color=black&tag=Warm&status=love&q=suede&archived=1')
		).toEqual({
			category: 'shoes',
			section: 'Boots',
			color: 'black',
			tag: 'warm',
			status: 'love',
			q: 'suede',
			archived: true
		});
	});

	it('falls back to defaults for bad values', () => {
		expect(parse('category=hats&status=great&archived=yes&section=%20%20&tag=&q=%20')).toEqual({
			category: null,
			section: null,
			color: null,
			tag: null,
			status: null,
			q: null,
			archived: false
		});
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
			'category=bottoms&section=Jeans&color=blue&tag=warm&status=donate&q=wide&archived=1'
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

	it('gives colors and tags for the filters', async () => {
		const data = await loadCloset(await setup(), url('category=bottoms'));
		expect(data.colors).toEqual(expect.arrayContaining(['blue', 'black']));
		expect(data.tags.map((t) => t.name)).toEqual(['warm']);
	});
});
