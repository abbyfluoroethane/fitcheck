// Tool tests. A real MCP client (the SDK Client with the Streamable HTTP transport) talks to
// handleMcpRequest, the same function that /mcp calls. So the zod input check of the SDK runs,
// and the results have the shape that Claude gets.

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ItemCreate } from '../../shared/types';
import { createFakeServices, TINY_JPEG, type FakeServices } from '../testing/fakes';
import { handleMcpRequest, SERVER_INSTRUCTIONS } from './server';

let services: FakeServices;
let client: Client;

beforeEach(async () => {
	services = createFakeServices();
	const transport = new StreamableHTTPClientTransport(new URL('http://localhost/mcp'), {
		fetch: (url, init) => handleMcpRequest(new Request(url, init), services)
	});
	client = new Client({ name: 'test', version: '1' });
	await client.connect(transport);
});

afterEach(async () => {
	await client.close();
});

async function call(name: string, args: Record<string, unknown> = {}): Promise<CallToolResult> {
	return (await client.callTool({ name, arguments: args })) as CallToolResult;
}

function texts(result: CallToolResult): string[] {
	return result.content.flatMap((block) => (block.type === 'text' ? [block.text] : []));
}

function images(result: CallToolResult) {
	return result.content.filter((block) => block.type === 'image');
}

/** The first text block that is JSON. A search can begin with a line of notes. */
function firstJson(result: CallToolResult): Record<string, unknown> {
	const raw = texts(result).find((value) => value.startsWith('{'));
	if (raw === undefined) throw new Error(`no JSON in ${texts(result).join(' | ')}`);
	return JSON.parse(raw) as Record<string, unknown>;
}

async function make(input: Partial<ItemCreate> & { name: string }, photo = false) {
	const item = await services.items.create({ category: 'tops', section: 'T-shirts', ...input });
	if (photo) await services.photos.save(item.id, TINY_JPEG);
	return item;
}

function expectJpegBlock(block: unknown) {
	const { type, data, mimeType, ...rest } = block as Record<string, unknown>;
	expect(type).toBe('image');
	expect(mimeType).toBe('image/jpeg');
	expect(rest).toEqual({});
	if (typeof data !== 'string') throw new Error('image data must be a base64 string');
	expect(data).not.toMatch(/^(https?|data):/);
	expect(Buffer.from(data, 'base64').equals(TINY_JPEG)).toBe(true);
}

describe('tool descriptions', () => {
	it('tell Claude that search has no images and contact_sheet is the cheap way to see items', async () => {
		const { tools } = await client.listTools();
		const describe = (name: string) => tools.find((tool) => tool.name === name)?.description ?? '';
		expect(describe('search_items')).toMatch(/no images/i);
		expect(describe('contact_sheet')).toMatch(/cheap/i);
		expect(describe('get_item')).toMatch(/image/i);
	});
});

describe('search_items', () => {
	it('passes the filters to the service and returns compact rows', async () => {
		const shirt = await make(
			{ name: 'Black tee', color: 'black', brand: 'Uniqlo', tags: ['basic'], notes: 'long note' },
			true
		);
		await make({ name: 'White tee', color: 'white' });
		await make({ category: 'bottoms', section: 'Jeans', name: 'Black jeans', color: 'black' });

		const result = await call('search_items', { category: 'tops', color: 'black' });
		expect(result.isError).toBeFalsy();
		expect(images(result)).toHaveLength(0);
		expect(result.content).toHaveLength(1);
		const body = firstJson(result);
		expect(body).toEqual({
			total_groups: 1,
			returned: 1,
			groups: [
				{
					group_id: shirt.groupId,
					category: 'tops',
					section: 'T-shirts',
					name: 'Black tee',
					brand: 'Uniqlo',
					model: null,
					variants: [
						{
							id: shirt.id,
							color: 'black',
							color_secondary: null,
							size_system: null,
							size: null,
							size_width: null,
							size_label: null,
							quantity: 1,
							unit: 'each',
							status: 'ok',
							location: 'Closet',
							wear: 'clean',
							last_worn_at: null,
							tags: ['basic'],
							has_photo: true
						}
					]
				}
			]
		});
	});

	it('uses compact JSON', async () => {
		await make({ name: 'Tee' });
		const [raw] = texts(await call('search_items'));
		expect(raw).not.toContain('\n');
		expect(raw).not.toContain(': ');
	});

	it('gives the full total when limit cuts the list', async () => {
		for (const name of ['A', 'B', 'C', 'D']) await make({ name });
		const body = firstJson(await call('search_items', { limit: 2 }));
		expect(body.total_groups).toBe(4);
		expect(body.returned).toBe(2);
		expect(body.groups).toHaveLength(2);
	});

	it('shows archived items only with include_archived, marked as archived', async () => {
		const old = await make({ name: 'Old tee' });
		await make({ name: 'New tee' });
		await services.items.archive(old.id);

		type Group = { name: string; variants: { archived?: boolean }[] };
		const plain = firstJson(await call('search_items'));
		expect((plain.groups as Group[]).map((row) => row.name)).toEqual(['New tee']);
		expect((plain.groups as Group[])[0].variants[0]).not.toHaveProperty('archived');

		const all = firstJson(await call('search_items', { include_archived: true }));
		const rows = all.groups as Group[];
		expect(rows.find((row) => row.name === 'Old tee')?.variants[0].archived).toBe(true);
		expect(rows.find((row) => row.name === 'New tee')?.variants[0]).not.toHaveProperty('archived');
	});

	it('finds by text and tag', async () => {
		await make({ name: 'Linen shirt', tags: ['summer'] });
		await make({ name: 'Wool sweater', tags: ['winter'] });
		expect(firstJson(await call('search_items', { text: 'linen' })).total_groups).toBe(1);
		expect(firstJson(await call('search_items', { tag: 'winter' })).total_groups).toBe(1);
	});

	it('nests variants of one item in one group, filtered by size', async () => {
		const base = await make({ name: 'Mock neck sweater', color: 'cream', size: 'XXL' });
		await services.items.addVariant(base.id, { color: 'black', size: 'XL' });
		await services.items.addVariant(base.id, { color: 'black', size: 'XXL' });
		type Group = { variants: { color: string; size: string }[] };
		const all = firstJson(await call('search_items'));
		expect(all.total_groups).toBe(1);
		expect((all.groups as Group[])[0].variants).toHaveLength(3);
		const xl = firstJson(await call('search_items', { size: 'xl' }));
		expect((xl.groups as Group[])[0].variants.map((row) => row.size)).toEqual(['XL']);
	});
});

describe('get_item', () => {
	it('returns all fields and the photo as an image block', async () => {
		const item = await make({ name: 'Black tee', fitNotes: 'boxy', notes: 'soft' }, true);
		const result = await call('get_item', { id: item.id });
		expect(result.isError).toBeFalsy();
		expect(result.content).toHaveLength(2);
		expect(result.content[0].type).toBe('text');
		expect(firstJson(result)).toMatchObject({
			id: item.id,
			name: 'Black tee',
			fit: null,
			fit_notes: 'boxy',
			style: null,
			notes: 'soft',
			color_secondary: null,
			acquired_on: null,
			archived_at: null,
			photo_count: 1
		});
		expectJpegBlock(result.content[1]);
	});

	it('gives no image block when the item has no photo', async () => {
		const item = await make({ name: 'Plain tee' });
		const result = await call('get_item', { id: item.id });
		expect(result.isError).toBeFalsy();
		expect(images(result)).toHaveLength(0);
		expect(firstJson(result).photo_count).toBe(0);
		expect(texts(result)[1]).toMatch(/no photo/i);
	});

	it('gives isError for an unknown id', async () => {
		const result = await call('get_item', { id: 'NOPE' });
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toContain('NOPE');
	});
});

describe('contact_sheet', () => {
	it('makes a sheet from ids, with the image first and a position list', async () => {
		const a = await make({ name: 'Tee A' }, true);
		const b = await make({ name: 'Tee B' });
		const result = await call('contact_sheet', { ids: [b.id, a.id] });
		expect(result.isError).toBeFalsy();
		expectJpegBlock(result.content[0]);
		const [list] = texts(result);
		expect(list).toContain(`1. Tee B (${b.id})`);
		expect(list).toContain(`2. Tee A (${a.id})`);
		expect(list).toMatch(/no photo.*: 1\b/i);
	});

	it('lists unknown ids in the text', async () => {
		const a = await make({ name: 'Tee A' }, true);
		const result = await call('contact_sheet', { ids: [a.id, 'GHOST'] });
		expect(result.isError).toBeFalsy();
		expect(images(result)).toHaveLength(1);
		expect(texts(result)[0]).toMatch(/unknown ids.*GHOST/i);
	});

	it('gives isError when no id is known', async () => {
		const result = await call('contact_sheet', { ids: ['GHOST'] });
		expect(result.isError).toBe(true);
		expect(images(result)).toHaveLength(0);
		expect(texts(result)[0]).toContain('GHOST');
	});

	it('makes a sheet from filters', async () => {
		const a = await make({ name: 'Red tee', color: 'red' }, true);
		await make({ name: 'Blue tee', color: 'blue' }, true);
		const result = await call('contact_sheet', { color: 'red' });
		expectJpegBlock(result.content[0]);
		expect(texts(result)[0]).toContain(`1. Red tee (red) (${a.id})`);
		expect(texts(result)[0]).not.toContain('Blue tee');
	});

	it('says when the filters match more than 20 items', async () => {
		for (let index = 0; index < 23; index++) await make({ name: `Tee ${index}` });
		const result = await call('contact_sheet', { category: 'tops' });
		const [list] = texts(result);
		expect(list).toMatch(/23 items match/);
		expect(list).toContain('20. ');
		expect(list).not.toContain('21. ');
	});

	it('uses ids when both ids and filters are given', async () => {
		const a = await make({ name: 'Red tee', color: 'red' });
		const result = await call('contact_sheet', { ids: [a.id], color: 'blue' });
		expect(texts(result)[0]).toContain(`1. Red tee (red) (${a.id})`);
	});

	it('returns plain text, not an error, when the filters match nothing', async () => {
		const result = await call('contact_sheet', { color: 'purple' });
		expect(result.isError).toBeFalsy();
		expect(images(result)).toHaveLength(0);
		expect(texts(result)[0]).toMatch(/no items match/i);
	});

	it('refuses 21 ids in the input check', async () => {
		const ids = Array.from({ length: 21 }, (_, index) => `ID${index}`);
		const result = await call('contact_sheet', { ids });
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toMatch(/ids/);
	});
});

describe('create_item, update_item, archive_item', () => {
	it('creates an item that get_item then shows', async () => {
		const created = firstJson(
			await call('create_item', {
				category: 'shoes',
				section: 'Sneakers',
				name: 'White sneakers',
				color_secondary: 'gray',
				acquired_on: '2025-03-01',
				tags: ['Daily']
			})
		);
		const got = firstJson(await call('get_item', { id: created.id }));
		expect(got).toMatchObject({
			category: 'shoes',
			name: 'White sneakers',
			color_secondary: 'gray',
			acquired_on: '2025-03-01',
			tags: ['daily']
		});
	});

	it('updates fields that get_item then shows', async () => {
		const item = await make({ name: 'Tee', color: 'black' });
		const result = await call('update_item', {
			id: item.id,
			name: 'Black tee',
			color_secondary: 'white'
		});
		expect(result.isError).toBeFalsy();
		const got = firstJson(await call('get_item', { id: item.id }));
		expect(got).toMatchObject({ name: 'Black tee', color: 'black', color_secondary: 'white' });
	});

	it('changes only the status when update_item gets only id and status', async () => {
		const item = await make({ name: 'Tee', color: 'black', brand: 'Muji', tags: ['basic'] });
		const before = firstJson(await call('get_item', { id: item.id }));
		await call('update_item', { id: item.id, status: 'love' });
		const after = firstJson(await call('get_item', { id: item.id }));
		expect(before.status).toBe('ok');
		expect(after).toEqual({ ...before, status: 'love', updated_at: after.updated_at });
	});

	it('archives an item that get_item then shows as archived', async () => {
		const item = await make({ name: 'Tee' });
		const archived = firstJson(await call('archive_item', { id: item.id }));
		expect(archived.archived_at).toEqual(expect.any(String));
		const got = firstJson(await call('get_item', { id: item.id }));
		expect(got.archived_at).toBe(archived.archived_at);
	});

	it('gives isError with the snake_case field name for bad input', async () => {
		const result = await call('create_item', {
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			acquired_on: 'March 2025'
		});
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toContain('acquired_on');
	});

	it('gives isError with the field name when the input check fails', async () => {
		const result = await call('create_item', { category: 'hats', section: 'Caps', name: 'Cap' });
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toContain('category');
	});

	it('takes a quantity and a unit, and picks the unit from the section when absent', async () => {
		const socks = firstJson(
			await call('create_item', {
				category: 'underwear',
				section: 'Socks',
				name: 'Wool socks',
				quantity: 4,
				color: 'denim_dark'
			})
		);
		expect(socks).toMatchObject({ quantity: 4, unit: 'pair', color: 'denim_dark' });
		const changed = firstJson(
			await call('update_item', { id: socks.id, unit: 'pack', quantity: 1 })
		);
		expect(changed).toMatchObject({ quantity: 1, unit: 'pack' });
		expect((await call('update_item', { id: socks.id, quantity: 0 })).isError).toBe(true);
	});

	it('gives isError for an unknown id', async () => {
		expect((await call('update_item', { id: 'NOPE', name: 'x' })).isError).toBe(true);
		expect((await call('archive_item', { id: 'NOPE' })).isError).toBe(true);
	});
});

describe('list_sections', () => {
	it('lists eight categories with counts, the statuses and the tags', async () => {
		await make({ name: 'Tee 1', tags: ['basic'] });
		await make({ name: 'Tee 2', tags: ['basic'] });
		await make({ category: 'shoes', section: 'Boots', name: 'Boots' });
		const archived = await make({ name: 'Old tee', tags: ['old'] });
		await services.items.archive(archived.id);

		const body = firstJson(await call('list_sections'));
		const categories = body.categories as {
			category: string;
			count: number;
			sections: { section: string; count: number; is_default: boolean }[];
		}[];
		expect(categories).toHaveLength(8);
		expect(categories.find((c) => c.category === 'tops')?.count).toBe(2);
		expect(categories.find((c) => c.category === 'shoes')?.count).toBe(1);
		expect(categories.find((c) => c.category === 'bottoms')?.count).toBe(0);
		const tees = categories
			.find((c) => c.category === 'tops')
			?.sections.find((s) => s.section === 'T-shirts');
		expect(tees?.count).toBe(2);
		expect(body.statuses).toEqual(
			expect.arrayContaining([expect.objectContaining({ status: 'love' })])
		);
		expect(body.tags).toEqual([{ name: 'basic', count: 2 }]);
	});
});

describe('errors that are not service errors', () => {
	it('give a general message and no details', async () => {
		services.items.searchGroups = () => Promise.reject(new Error('disk on fire at /secret/path'));
		const original = console.error;
		console.error = () => {};
		try {
			const result = await call('search_items');
			expect(result.isError).toBe(true);
			expect(texts(result)[0]).not.toContain('/secret/path');
		} finally {
			console.error = original;
		}
	});
});

describe('variant tools', () => {
	it('add_variant makes a variant with the group fields of the base', async () => {
		const base = await make({
			name: 'Mock neck sweater',
			brand: 'Amazon Essentials',
			color: 'cream'
		});
		const result = await call('add_variant', { base_id: base.id, color: 'pink', size: 'XL' });
		expect(result.isError).toBeFalsy();
		expect(firstJson(result)).toMatchObject({
			group_id: base.groupId,
			name: 'Mock neck sweater',
			brand: 'Amazon Essentials',
			color: 'pink',
			size: 'XL',
			other_variants: [expect.objectContaining({ id: base.id, color: 'cream' })]
		});
	});

	it('join_group and leave_group move an item in and out of a group', async () => {
		const base = await make({ name: 'Mock neck sweater', color: 'cream' });
		const loose = await make({ name: 'Black mock neck', color: 'black' });
		const joined = firstJson(await call('join_group', { id: loose.id, target_id: base.id }));
		expect(joined).toMatchObject({
			group_id: base.groupId,
			name: 'Mock neck sweater',
			color: 'black'
		});
		const left = firstJson(await call('leave_group', { id: loose.id }));
		expect(left.group_id).not.toBe(base.groupId);
		expect(left.other_variants).toEqual([]);
	});

	it('join_group gives isError for an unknown id', async () => {
		const base = await make({ name: 'Tee' });
		const result = await call('join_group', { id: 'NOPE', target_id: base.id });
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toMatch(/search_items/);
	});
});

describe('add_item_photo_from_url', () => {
	it('adds the photo and returns the item with the image', async () => {
		const item = await make({ name: 'Work boots' });
		const result = await call('add_item_photo_from_url', {
			id: item.id,
			url: 'https://shop.example.com/boots.jpg'
		});
		expect(result.isError).toBeFalsy();
		expect(services.fetchedUrls).toEqual(['https://shop.example.com/boots.jpg']);
		expect(firstJson(result)).toMatchObject({
			id: item.id,
			photo_count: 1,
			background_removed: false
		});
		expectJpegBlock(images(result)[0]);
	});

	it('removes the background when the server can', async () => {
		services = createFakeServices({ backgroundRemover: true });
		const transport = new StreamableHTTPClientTransport(new URL('http://localhost/mcp'), {
			fetch: (url, init) => handleMcpRequest(new Request(url, init), services)
		});
		await client.close();
		client = new Client({ name: 'test', version: '1' });
		await client.connect(transport);
		const item = await make({ name: 'Polley' });
		const result = await call('add_item_photo_from_url', {
			id: item.id,
			url: 'https://shop.example.com/polley.jpg'
		});
		expect(firstJson(result).background_removed).toBe(true);
	});

	it('refuses an address that is not a URL', async () => {
		const item = await make({ name: 'Work boots' });
		const result = await call('add_item_photo_from_url', { id: item.id, url: 'not a url' });
		expect(result.isError).toBe(true);
	});
});

describe('sizes', () => {
	it('creates an item with a size system, and returns the long label', async () => {
		const result = await call('create_item', {
			category: 'shoes',
			section: 'Boots',
			name: 'Chelsea boots',
			size_system: 'womens_shoe',
			size: '13',
			size_width: 'wide'
		});
		expect(result.isError).toBeFalsy();
		expect(firstJson(result)).toMatchObject({
			size_system: 'womens_shoe',
			size: '13',
			size_width: 'wide',
			size_label: "Women's 13, wide"
		});
	});

	it('reads a size with no system, and lists the right sizes for a wrong one', async () => {
		const plain = await call('create_item', {
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			size: 'xxl'
		});
		expect(firstJson(plain)).toMatchObject({ size_system: 'unisex', size: '2XL' });
		const wrong = await call('create_item', {
			category: 'tops',
			section: 'T-shirts',
			name: 'Tee',
			size_system: 'womens_numeric',
			size: 'XL'
		});
		expect(wrong.isError).toBe(true);
		expect(texts(wrong)[0]).toMatch(/size: Choose a Women's numerical size: 00, 0, 2/);
	});

	it('finds a size in any system when search gives no system', async () => {
		await make({ name: 'Unisex tee', sizeSystem: 'unisex', size: 'XL' });
		await make({ name: 'Women tee', sizeSystem: 'womens', size: 'XL' });
		await make({ name: 'Small tee', sizeSystem: 'unisex', size: 'S' });
		const body = firstJson(await call('search_items', { size: 'XL' }));
		expect(body.total_groups).toBe(2);
		const womens = firstJson(await call('search_items', { size_system: 'womens', size: 'xl' }));
		expect(womens.total_groups).toBe(1);
	});

	it('lists the size systems with their sizes, and those of each category', async () => {
		const body = firstJson(await call('list_sections'));
		const systems = body.size_systems as { size_system: string; sizes: unknown }[];
		expect(systems.find((entry) => entry.size_system === 'womens_plus')?.sizes).toEqual([
			'1X',
			'2X',
			'3X',
			'4X',
			'5X'
		]);
		expect(systems.find((entry) => entry.size_system === 'bra')?.sizes).toMatch(/38DD/);
		const categories = body.categories as { category: string; size_systems: string[] }[];
		expect(categories.find((entry) => entry.category === 'shoes')?.size_systems).toEqual([
			'womens_shoe',
			'mens_shoe',
			'other'
		]);
	});
});

describe('styles', () => {
	it('creates an item with labels and keys, and returns keys, inches and style lines', async () => {
		const result = await call('create_item', {
			category: 'bottoms',
			section: 'Jeans',
			name: 'Wide jeans',
			fit: 'Loose',
			cut: 'Wide Leg',
			rise: 'high',
			length: 'full',
			fit_notes: 'Stretchy'
		});
		expect(result.isError).toBeFalsy();
		const body = firstJson(result);
		expect(body).toMatchObject({
			fit: 'relaxed',
			cut: 'wide_leg',
			rise: 'high',
			length: 'full',
			inseam: null,
			heel_height: null,
			fit_notes: 'Stretchy',
			style: 'Fit: Relaxed\nCut: Wide leg\nRise: High\nLength: Full'
		});
		expect(body).not.toHaveProperty('heelHeight');
	});

	it('updates style fields, numbers in inches, and null clears one', async () => {
		const shoes = firstJson(
			await call('create_item', { category: 'shoes', section: 'Heels', name: 'Block heels' })
		);
		const changed = firstJson(
			await call('update_item', {
				id: shoes.id,
				heel_shape: 'block',
				heel_height: 2.7,
				platform_height: 1.3
			})
		);
		expect(changed).toMatchObject({
			heel: 'mid',
			heel_shape: 'block',
			heel_height: 2.7,
			platform_height: 1.3,
			style: 'Heel: Mid\nHeel shape: Block\nHeel height: 2.7 in\nPlatform: 1.3 in'
		});
		const cleared = firstJson(await call('update_item', { id: shoes.id, heel_shape: null }));
		expect(cleared.heel_shape).toBeNull();
	});

	it('gives an error that lists the valid values for the category', async () => {
		const result = await call('create_item', {
			category: 'bottoms',
			section: 'Jeans',
			name: 'Jeans',
			cut: 'sideways'
		});
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toMatch(/cut: choose one of skinny, slim, straight/);
		const number = await call('create_item', {
			category: 'shoes',
			section: 'Heels',
			name: 'Heels',
			heel_height: 20
		});
		expect(number.isError).toBe(true);
		expect(texts(number)[0]).toMatch(/heel_height: .*0 to 8/);
	});

	it('tells Claude to put free text for the fit in fit_notes', async () => {
		const item = await make({ name: 'Tee' });
		const result = await call('update_item', { id: item.id, fit: 'Shapeless on her' });
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toMatch(/fit: choose one of fitted, regular, relaxed, oversized/);
		expect(texts(result)[0]).toContain('fit_notes');
		const variant = await call('add_variant', { base_id: item.id, fit: 'a bit baggy' });
		expect(texts(variant)[0]).toContain('fit_notes');
	});

	it('add_variant takes fit and fit_notes, and keeps the shared style of the base', async () => {
		const base = firstJson(
			await call('create_item', {
				category: 'bottoms',
				section: 'Jeans',
				name: 'Jeans',
				cut: 'straight',
				fit: 'regular'
			})
		);
		const variant = firstJson(
			await call('add_variant', { base_id: base.id, fit: 'fitted', fit_notes: 'Size down' })
		);
		expect(variant).toMatchObject({ cut: 'straight', fit: 'fitted', fit_notes: 'Size down' });
	});

	it('takes the old fit key tight as fitted, in writes and in filters', async () => {
		const base = firstJson(
			await call('create_item', {
				category: 'tops',
				section: 'T-shirts',
				name: 'Tee',
				fit: 'tight'
			})
		);
		expect(base.fit).toBe('fitted');
		const tight = firstJson(await call('search_items', { fit: 'tight' }));
		const fitted = firstJson(await call('search_items', { fit: 'fitted' }));
		expect(tight).toEqual(fitted);
		expect(tight.total_groups).toBe(1);
	});

	it('searches by one style value or a list', async () => {
		const straight = await make({
			category: 'bottoms',
			section: 'Jeans',
			name: 'Straight jeans',
			cut: 'straight',
			fit: 'regular'
		});
		await make({ category: 'bottoms', section: 'Jeans', name: 'Wide jeans', cut: 'wide_leg' });
		await make({ category: 'bottoms', section: 'Jeans', name: 'Skinny jeans', cut: 'skinny' });
		const one = firstJson(await call('search_items', { cut: 'Straight' }));
		expect(one.total_groups).toBe(1);
		expect(one.groups).toEqual([
			expect.objectContaining({
				name: 'Straight jeans',
				cut: 'straight',
				variants: [expect.objectContaining({ id: straight.id, fit: 'regular' })]
			})
		]);
		const two = firstJson(await call('search_items', { cut: ['straight', 'Wide leg'] }));
		expect(two.total_groups).toBe(2);
	});

	it('list_sections lists the style fields of each category and of the sections that differ', async () => {
		const body = firstJson(await call('list_sections'));
		type Section = { section: string; style_fields?: Record<string, unknown> };
		const categories = body.categories as {
			category: string;
			sections: Section[];
			style_fields: Record<string, unknown>;
		}[];
		const bottoms = categories.find((entry) => entry.category === 'bottoms');
		expect(Object.keys(bottoms?.style_fields ?? {})).toEqual(['fit', 'cut', 'rise', 'length']);
		expect(bottoms?.style_fields.fit).toEqual(['fitted', 'regular', 'relaxed', 'oversized']);
		const shorts = bottoms?.sections.find((entry) => entry.section === 'Shorts');
		expect(shorts?.style_fields?.length).toEqual(['micro', 'short', 'mid_thigh', 'bermuda']);
		expect(String(shorts?.style_fields?.inseam)).toMatch(/1 to 12/);
		expect(bottoms?.sections.find((entry) => entry.section === 'Jeans')).not.toHaveProperty(
			'style_fields'
		);
		const shoes = categories.find((entry) => entry.category === 'shoes');
		expect(Object.keys(shoes?.style_fields ?? {})).toEqual([
			'heel',
			'heel_shape',
			'heel_height',
			'platform_height'
		]);
		expect(categories.find((entry) => entry.category === 'accessories')?.style_fields).toEqual({});
	});
});

describe('profile and fit status', () => {
	const skirt = (size: string, extra: Partial<ItemCreate> = {}) =>
		make({
			category: 'dresses_skirts',
			section: 'Skirts',
			name: `Skirt ${size}`,
			sizeSystem: 'womens_plus_numeric',
			size,
			...extra
		});

	it('get_profile starts empty', async () => {
		expect(firstJson(await call('get_profile'))).toEqual({
			length_unit: 'in',
			measurements: [],
			history: [],
			current_sizes: {},
			current_location: null,
			current_location_id: null
		});
	});

	it('update_profile adds measurements, sets current sizes and refits the variants', async () => {
		const small = await skirt('20W');
		const same = await skirt('22W');
		const body = firstJson(
			await call('update_profile', {
				add_measurements: [
					{ kind: 'waist', value: 40, measured_on: '2026-12-01' },
					{ kind: 'hip', value: 132, unit: 'cm', measured_on: '2026-12-01' }
				],
				current_sizes: { womens_plus_numeric: '22w', bra: '40DD' }
			})
		);
		expect(body.refitted).toBe(2);
		expect(body.current_sizes).toEqual({ womens_plus_numeric: '22W', bra: '40DD' });
		expect(body.measurements).toEqual([
			expect.objectContaining({ kind: 'waist', value: 40, unit: 'in', value_cm: 101.6 }),
			expect.objectContaining({ kind: 'hip', value: 52, unit: 'in', value_cm: 132 })
		]);
		const found = firstJson(await call('search_items', { fit_status: 'outgrown' }));
		expect(found.total_groups).toBe(1);
		expect(JSON.stringify(found)).toContain(small.id);
		const item = firstJson(await call('get_item', { id: same.id }));
		expect(item).toMatchObject({
			fit_status: 'fits',
			fit_status_source: 'inferred',
			fit_status_label: 'Fits (inferred)'
		});
	});

	it('update_profile refuses a bad size with the valid ones', async () => {
		const result = await call('update_profile', { current_sizes: { womens_plus_numeric: '23W' } });
		expect(result.isError).toBe(true);
		expect(texts(result)[0]).toMatch(/current_sizes\.womens_plus_numeric: .*22W/);
	});

	it('update_item sets a manual fit status that a new current size keeps', async () => {
		const item = await skirt('22W');
		const changed = firstJson(await call('update_item', { id: item.id, fit_status: 'snug' }));
		expect(changed).toMatchObject({ fit_status: 'snug', fit_status_source: 'manual' });
		await call('update_profile', { current_sizes: { womens_plus_numeric: '26W' } });
		expect(firstJson(await call('get_item', { id: item.id }))).toMatchObject({
			fit_status: 'snug',
			fit_status_source: 'manual'
		});
		const reset = firstJson(await call('update_item', { id: item.id, fit_status: null }));
		expect(reset).toMatchObject({ fit_status: 'too_small', fit_status_source: 'inferred' });
	});

	it('search_items and contact_sheet filter by fit status, with the shortcuts', async () => {
		await call('update_profile', { current_sizes: { womens_plus_numeric: '22W' } });
		await skirt('20W');
		await skirt('22W', { fitStatus: 'loose' });
		await make({ name: 'Tee' }, true);
		const wearable = firstJson(await call('search_items', { fit_status: 'wearable' }));
		expect(wearable.total_groups).toBe(1);
		const groups = wearable.groups as { variants: Record<string, unknown>[] }[];
		expect(groups[0].variants[0]).toMatchObject({
			fit_status: 'loose',
			fit_status_source: 'manual'
		});
		const list = firstJson(await call('search_items', { fit_status: ['too_small', 'unknown'] }));
		expect(list.total_groups).toBe(2);
		const sheet = await call('contact_sheet', { fit_status: 'unknown' });
		expect(texts(sheet).join('\n')).toMatch(/1 items/);
		const bad = await call('search_items', { fit_status: 'tight' });
		expect(bad.isError).toBe(true);
	});

	it('list_sections lists the fit status values and shortcuts', async () => {
		const body = firstJson(await call('list_sections'));
		const fit = body.fit_statuses as { values: { fit_status: string }[]; filter_shortcuts: object };
		expect(fit.values.map((v) => v.fit_status)).toEqual([
			'too_small',
			'snug',
			'fits',
			'loose',
			'too_big'
		]);
		expect(Object.keys(fit.filter_shortcuts)).toEqual(['wearable', 'outgrown', 'unknown']);
	});
});

describe('locations and wear', () => {
	/** Makes Closet (the default) and Cabin, and one item in each. */
	async function twoPlaces() {
		const closet = await services.locations.getDefault();
		const cabin = await services.locations.create('Cabin');
		const home = await make({ name: 'Home tee' });
		const away = await make({ name: 'Cabin tee', locationId: cabin.id });
		return { closet, cabin, home, away };
	}

	const names = (body: Record<string, unknown>) =>
		(body.groups as { name: string }[]).map((group) => group.name);

	it('search_items searches the current location and says so', async () => {
		const { cabin } = await twoPlaces();
		await services.profile.update({ currentLocationId: cabin.id });
		const result = await call('search_items');
		expect(texts(result)[0]).toBe(
			'Showing items at Cabin, the current location. Pass location: "all" to search everywhere.'
		);
		expect(names(firstJson(result))).toEqual(['Cabin tee']);
	});

	it('search_items with location "all" searches everywhere, with no note', async () => {
		const { cabin } = await twoPlaces();
		await services.profile.update({ currentLocationId: cabin.id });
		const result = await call('search_items', { location: 'all' });
		expect(texts(result)).toHaveLength(1);
		expect(names(firstJson(result)).sort()).toEqual(['Cabin tee', 'Home tee']);
	});

	it('search_items searches everywhere when no location is current', async () => {
		await twoPlaces();
		const result = await call('search_items');
		expect(texts(result)).toHaveLength(1);
		expect(firstJson(result).total_groups).toBe(2);
	});

	it('search_items takes a location by name, ignoring case, or a list', async () => {
		await twoPlaces();
		expect(names(firstJson(await call('search_items', { location: 'cABIN' })))).toEqual([
			'Cabin tee'
		]);
		const both = firstJson(await call('search_items', { location: ['closet', 'Cabin'] }));
		expect(both.total_groups).toBe(2);
	});

	it('gives an error that lists the names for an unknown location', async () => {
		await twoPlaces();
		for (const [tool, args] of [
			['search_items', { location: 'Attic' }],
			['create_item', { category: 'tops', section: 'T-shirts', name: 'Tee', location: 'Attic' }],
			['move_items', { ids: ['x'], location: 'Attic' }]
		] as const) {
			const result = await call(tool, args);
			expect(result.isError).toBe(true);
			expect(texts(result)[0]).toBe(
				'No location "Attic". The locations are: Closet, Cabin. Use create_location to make one.'
			);
		}
	});

	it('search_items shows dirty items too, with no note, and each variant says its wear', async () => {
		const { home } = await twoPlaces();
		await services.items.update(home.id, { wear: 'dirty' });
		const result = await call('search_items');
		expect(texts(result)).toHaveLength(1);
		expect(texts(result).join('\n')).not.toMatch(/left out/i);
		const body = firstJson(result);
		expect(names(body).sort()).toEqual(['Cabin tee', 'Home tee']);
		const wear = (body.groups as { name: string; variants: { wear: string }[] }[]).map((group) => [
			group.name,
			group.variants.map((variant) => variant.wear)
		]);
		expect(wear.sort()).toEqual([
			['Cabin tee', ['clean']],
			['Home tee', ['dirty']]
		]);
	});

	it('search_items takes wear as a filter, and "worn" as dirty', async () => {
		const { home } = await twoPlaces();
		await services.items.update(home.id, { wear: 'dirty' });
		const dirty = await call('search_items', { wear: 'dirty' });
		expect(texts(dirty)).toHaveLength(1);
		expect(names(firstJson(dirty))).toEqual(['Home tee']);
		expect(names(firstJson(await call('search_items', { wear: 'worn' })))).toEqual(['Home tee']);
		expect(names(firstJson(await call('search_items', { wear: 'clean' })))).toEqual(['Cabin tee']);
		const all = firstJson(await call('search_items', { wear: ['clean', 'dirty', 'worn'] }));
		expect(all.total_groups).toBe(2);
		expect((await call('search_items', { wear: 'muddy' })).isError).toBe(true);
	});

	it('contact_sheet shows dirty items too, and names the dirty cells', async () => {
		const { cabin, home, away } = await twoPlaces();
		await services.profile.update({ currentLocationId: cabin.id });
		await services.items.update(away.id, { wear: 'dirty' });
		const sheet = texts(await call('contact_sheet')).join('\n');
		expect(sheet).toMatch(/^Showing items at Cabin, the current location/);
		expect(sheet).toMatch(/1 items/);
		expect(sheet).toMatch(/Dirty: 1\./);
		expect(sheet).not.toMatch(/left out/i);
		const byIds = texts(await call('contact_sheet', { ids: [home.id, away.id] })).join('\n');
		expect(byIds).toMatch(/Dirty: 2\./);
		const clean = texts(await call('contact_sheet', { wear: 'clean' }));
		expect(clean[0]).toMatch(/No sheet was made/);
	});

	it('every item output has location, wear and last_worn_at', async () => {
		const { away } = await twoPlaces();
		const body = firstJson(await call('get_item', { id: away.id }));
		expect(body).toMatchObject({ location: 'Cabin', wear: 'clean', last_worn_at: null });
	});

	it('create_item, update_item and add_variant take location and wear', async () => {
		await twoPlaces();
		const made = firstJson(
			await call('create_item', {
				category: 'tops',
				section: 'T-shirts',
				name: 'Linen shirt',
				location: 'cabin',
				wear: 'worn'
			})
		);
		// "worn" is another word for dirty.
		expect(made).toMatchObject({ location: 'Cabin', wear: 'dirty' });
		expect(made.last_worn_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		const variant = firstJson(await call('add_variant', { base_id: made.id, color: 'white' }));
		expect(variant).toMatchObject({ location: 'Cabin', wear: 'clean' });
		const moved = firstJson(
			await call('update_item', { id: variant.id, location: 'Closet', wear: 'dirty' })
		);
		expect(moved).toMatchObject({ location: 'Closet', wear: 'dirty' });
		const plain = firstJson(
			await call('create_item', { category: 'tops', section: 'T-shirts', name: 'Plain' })
		);
		expect(plain).toMatchObject({ location: 'Closet', wear: 'clean' });
	});

	it('move_items moves many items, and nothing when one id is unknown', async () => {
		const { cabin, home } = await twoPlaces();
		const other = await make({ name: 'Other tee' });
		const result = firstJson(
			await call('move_items', { ids: [home.id, other.id], location: 'Cabin' })
		);
		expect(result).toEqual({ moved: 2, location: 'Cabin' });
		expect((await services.items.get(other.id))?.locationId).toBe(cabin.id);
		const bad = await call('move_items', { ids: [home.id, 'nope'], location: 'Closet' });
		expect(bad.isError).toBe(true);
		expect((await services.items.get(home.id))?.locationId).toBe(cabin.id);
	});

	it('set_wear marks many items and sets last_worn_at', async () => {
		const { home, away } = await twoPlaces();
		const result = firstJson(await call('set_wear', { ids: [home.id, away.id], wear: 'dirty' }));
		expect(result).toEqual({ updated: 2, wear: 'dirty' });
		const item = await services.items.get(home.id);
		expect(item?.wear).toBe('dirty');
		expect(item?.lastWornAt).not.toBeNull();
		expect((await call('set_wear', { ids: [home.id], wear: 'muddy' })).isError).toBe(true);
	});

	it('set_wear takes "worn" as dirty, and clean keeps last_worn_at', async () => {
		const { home } = await twoPlaces();
		const worn = firstJson(await call('set_wear', { ids: [home.id], wear: 'worn' }));
		expect(worn).toEqual({ updated: 1, wear: 'dirty' });
		expect((await services.items.get(home.id))?.wear).toBe('dirty');
		const clean = firstJson(await call('set_wear', { ids: [home.id], wear: 'clean' }));
		expect(clean).toEqual({ updated: 1, wear: 'clean' });
		const item = await services.items.get(home.id);
		expect(item?.wear).toBe('clean');
		expect(item?.lastWornAt).not.toBeNull();
	});

	it('list_locations, create_location and rename_location', async () => {
		await twoPlaces();
		const made = firstJson(await call('create_location', { name: 'Storage bin' }));
		expect(made).toMatchObject({ name: 'Storage bin', default: false, current: false });
		const taken = await call('create_location', { name: 'storage BIN' });
		expect(taken.isError).toBe(true);
		const renamed = firstJson(
			await call('rename_location', { location: 'storage bin', name: 'Under-bed bin' })
		);
		expect(renamed).toMatchObject({ id: made.id, name: 'Under-bed bin' });
		await call('update_profile', { current_location: 'cabin' });
		const list = firstJson(await call('list_locations'));
		expect(list.current_location).toBe('Cabin');
		expect(list.locations).toEqual([
			expect.objectContaining({ name: 'Closet', default: true, current: false, item_count: 1 }),
			expect.objectContaining({ name: 'Cabin', default: false, current: true, item_count: 1 }),
			expect.objectContaining({ name: 'Under-bed bin', item_count: 0 })
		]);
	});

	it('get_profile and update_profile carry current_location, and null is everywhere', async () => {
		const { cabin } = await twoPlaces();
		const set = firstJson(await call('update_profile', { current_location: 'CABIN' }));
		expect(set).toMatchObject({ current_location: 'Cabin', current_location_id: cabin.id });
		expect(firstJson(await call('get_profile')).current_location).toBe('Cabin');
		const byId = firstJson(await call('update_profile', { current_location: cabin.id }));
		expect(byId.current_location).toBe('Cabin');
		const cleared = firstJson(await call('update_profile', { current_location: null }));
		expect(cleared.current_location).toBeNull();
		const bad = await call('update_profile', { current_location: 'Moon' });
		expect(bad.isError).toBe(true);
		expect(texts(bad)[0]).toMatch(/The locations are: Closet, Cabin/);
	});

	it('tells Claude to keep dirty items out of an outfit, and to mark what the user wore', async () => {
		const { tools } = await client.listTools();
		const describe = (name: string) => tools.find((tool) => tool.name === name)?.description ?? '';
		expect(describe('search_items')).toMatch(/do not put a dirty item in an outfit unless/i);
		expect(describe('search_items')).not.toMatch(/left out/i);
		expect(describe('contact_sheet')).not.toMatch(/no dirty items/i);
		expect(describe('set_wear')).toMatch(/dirty when the user says they wore/i);
		expect(SERVER_INSTRUCTIONS).toMatch(/Every item says its wear/);
		expect(SERVER_INSTRUCTIONS).toMatch(/set_wear with dirty/);
		expect(SERVER_INSTRUCTIONS).not.toMatch(/worn or dirty|leaves out/);
	});
});
