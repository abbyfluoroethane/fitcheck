import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../server/testing/fakes';
import type { Item } from '../shared/types';
import {
	activeFilterCount,
	clearFilters,
	gridUrl,
	groupBySection,
	parseGridState
} from './filters';
import { loadGrid } from './load';
import { tileColorFor } from './tile-color';

const parse = (query: string) => parseGridState(new URLSearchParams(query));

describe('parseGridState', () => {
	it('uses the first category and no filters for an empty URL', () => {
		expect(parse('')).toEqual({
			category: 'tops',
			section: null,
			color: null,
			tag: null,
			status: null,
			archived: false
		});
	});

	it('reads every parameter', () => {
		expect(
			parse('category=shoes&section=Boots&color=black&tag=Warm&status=love&archived=1')
		).toEqual({
			category: 'shoes',
			section: 'Boots',
			color: 'black',
			tag: 'warm',
			status: 'love',
			archived: true
		});
	});

	it('falls back to defaults for bad values', () => {
		expect(parse('category=hats&status=great&archived=yes&section=%20%20&tag=')).toEqual({
			category: 'tops',
			section: null,
			color: null,
			tag: null,
			status: null,
			archived: false
		});
	});
});

describe('gridUrl', () => {
	it('leaves out defaults', () => {
		expect(gridUrl({ category: 'tops' })).toBe('/');
		expect(gridUrl({ category: 'shoes' })).toBe('/?category=shoes');
	});

	it('round trips with parseGridState', () => {
		const state = parse(
			'category=bottoms&section=Jeans&color=blue&tag=warm&status=donate&archived=1'
		);
		const url = new URL(gridUrl(state), 'http://x');
		expect(parseGridState(url.searchParams)).toEqual(state);
	});

	it('encodes text', () => {
		expect(gridUrl({ category: 'tops', section: 'Blouses & button-ups' })).toBe(
			'/?section=Blouses+%26+button-ups'
		);
	});

	it('clearFilters keeps the category', () => {
		const state = parse('category=shoes&section=Boots&archived=1');
		expect(activeFilterCount(state)).toBe(2);
		expect(clearFilters(state)).toMatchObject({
			category: 'shoes',
			section: null,
			archived: false
		});
		expect(gridUrl(clearFilters(state))).toBe('/?category=shoes');
	});
});

describe('groupBySection', () => {
	const item = (id: string, section: string) => ({ id, section }) as Item;

	it('follows the section order, then other sections A to Z', () => {
		const groups = groupBySection(
			[
				item('1', 'Zebra'),
				item('2', 'Jeans'),
				item('3', 'Apple'),
				item('4', 'Shorts'),
				item('5', 'jeans')
			],
			['Shorts', 'Jeans']
		);
		expect(groups.map((g) => g.section)).toEqual(['Shorts', 'Jeans', 'Apple', 'Zebra']);
		expect(groups[1].items.map((i) => i.id)).toEqual(['2', '5']);
	});

	it('gives no group for no items', () => {
		expect(groupBySection([], ['Jeans'])).toEqual([]);
	});
});

describe('tileColorFor', () => {
	it('uses the item color when it names a known color', () => {
		expect(tileColorFor('x', 'Navy blue')).toBe('blue');
		expect(tileColorFor('x', 'dark green')).toBe('green');
	});

	it('is stable for the same name', () => {
		expect(tileColorFor('Linen shirt', '')).toBe(tileColorFor('Linen shirt', ''));
	});
});

describe('loadGrid', () => {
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
	const url = (query: string) => new URL(`http://localhost/?${query}`);

	it('shows the first category by default', async () => {
		const data = await loadGrid(await setup(), url(''));
		expect(data.state.category).toBe('tops');
		expect(data.items.map((i) => i.name)).toEqual(['Plain tee']);
	});

	it('groups a category by section in the default order', async () => {
		const data = await loadGrid(await setup(), url('category=bottoms'));
		expect(data.groups.map((g) => g.section)).toEqual(['Jeans', 'Shorts']);
		expect(data.items).toHaveLength(3);
		expect(data.sections.map((s) => s.section)).toContain('Jeans');
	});

	it('applies the filters', async () => {
		const services = await setup();
		expect((await loadGrid(services, url('category=bottoms&section=Shorts'))).items).toHaveLength(
			1
		);
		expect((await loadGrid(services, url('category=bottoms&color=blue'))).items).toHaveLength(1);
		expect((await loadGrid(services, url('category=bottoms&tag=warm'))).items).toHaveLength(1);
		expect(
			(await loadGrid(services, url('category=bottoms&status=donate'))).items.map((i) => i.name)
		).toEqual(['Black jeans']);
	});

	it('hides archived items unless asked', async () => {
		const services = await setup();
		expect((await loadGrid(services, url('category=bottoms'))).items).toHaveLength(3);
		const all = await loadGrid(services, url('category=bottoms&archived=1'));
		expect(all.items).toHaveLength(4);
	});

	it('gives colors and tags for the filters', async () => {
		const data = await loadGrid(await setup(), url('category=bottoms'));
		expect(data.colors).toEqual(expect.arrayContaining(['blue', 'black']));
		expect(data.tags.map((t) => t.name)).toEqual(['warm']);
	});
});
