// Tool tests. A real MCP client (the SDK Client with the Streamable HTTP transport) talks to
// handleMcpRequest, the same function that /mcp calls. So the zod input check of the SDK runs,
// and the results have the shape that Claude gets.

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ItemCreate } from '../../shared/types';
import { createFakeServices, TINY_JPEG, type FakeServices } from '../testing/fakes';
import { handleMcpRequest } from './server';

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

function firstJson(result: CallToolResult): Record<string, unknown> {
	return JSON.parse(texts(result)[0]) as Record<string, unknown>;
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
			total: 1,
			returned: 1,
			items: [
				{
					id: shirt.id,
					category: 'tops',
					section: 'T-shirts',
					name: 'Black tee',
					color: 'black',
					color_secondary: null,
					brand: 'Uniqlo',
					size: null,
					quantity: 1,
					unit: 'each',
					status: 'ok',
					tags: ['basic'],
					has_photo: true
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
		expect(body.total).toBe(4);
		expect(body.returned).toBe(2);
		expect(body.items).toHaveLength(2);
	});

	it('shows archived items only with include_archived, marked as archived', async () => {
		const old = await make({ name: 'Old tee' });
		await make({ name: 'New tee' });
		await services.items.archive(old.id);

		const plain = firstJson(await call('search_items'));
		expect((plain.items as { name: string }[]).map((row) => row.name)).toEqual(['New tee']);
		expect(plain.items as object[]).not.toContainEqual(expect.objectContaining({ archived: true }));

		const all = firstJson(await call('search_items', { include_archived: true }));
		const rows = all.items as { name: string; archived?: boolean }[];
		expect(rows.find((row) => row.name === 'Old tee')?.archived).toBe(true);
		expect(rows.find((row) => row.name === 'New tee')).not.toHaveProperty('archived');
	});

	it('finds by text and tag', async () => {
		await make({ name: 'Linen shirt', tags: ['summer'] });
		await make({ name: 'Wool sweater', tags: ['winter'] });
		expect(firstJson(await call('search_items', { text: 'linen' })).total).toBe(1);
		expect(firstJson(await call('search_items', { tag: 'winter' })).total).toBe(1);
	});
});

describe('get_item', () => {
	it('returns all fields and the photo as an image block', async () => {
		const item = await make({ name: 'Black tee', fit: 'boxy', notes: 'soft' }, true);
		const result = await call('get_item', { id: item.id });
		expect(result.isError).toBeFalsy();
		expect(result.content).toHaveLength(2);
		expect(result.content[0].type).toBe('text');
		expect(firstJson(result)).toMatchObject({
			id: item.id,
			name: 'Black tee',
			fit: 'boxy',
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
		expect(texts(result)[0]).toContain(`1. Red tee (${a.id})`);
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
		expect(texts(result)[0]).toContain(`1. Red tee (${a.id})`);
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
		services.items.search = () => Promise.reject(new Error('disk on fire at /secret/path'));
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
