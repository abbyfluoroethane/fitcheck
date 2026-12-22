import { describe, expect, it } from 'vitest';
import { NotImplementedError } from '../errors';
import type { ItemService } from '../items';
import { createFakeServices } from '../testing/fakes';
import { OUTLINE_EXPORT } from './fixture';
import { parseWardrobeMarkdown } from './parse';
import { importRows } from './run';

const rows = () => parseWardrobeMarkdown(OUTLINE_EXPORT).rows;

describe('importRows', () => {
	it('makes the items with the parsed fields', async () => {
		const { items } = createFakeServices();
		const summary = await importRows(items, rows(), { category: 'bottoms' });
		expect(summary).toMatchObject({ rowsRead: 3, created: 3, skipped: 0, failed: 0 });
		const all = await items.search({ category: 'bottoms' });
		expect(all.map((i) => i.name)).toEqual([
			'Straight jeans',
			'Fleece-lined leggings',
			'Printed leggings'
		]);
		const printed = all.find((i) => i.name === 'Printed leggings');
		expect(printed).toMatchObject({
			section: 'Leggings',
			color: 'blue',
			colorSecondary: 'white',
			status: 'rarely',
			fit: null,
			fitNotes: 'Loose at the knee'
		});
	});

	it('makes no item on a second run', async () => {
		const { items } = createFakeServices();
		await importRows(items, rows(), { category: 'bottoms' });
		const second = await importRows(items, rows(), { category: 'bottoms' });
		expect(second).toMatchObject({ created: 0, skipped: 3 });
		expect(await items.count()).toBe(3);
	});

	it('matches an existing item with no regard to case, also when archived', async () => {
		const { items } = createFakeServices();
		const old = await items.create({
			category: 'bottoms',
			section: 'leggings',
			name: 'PRINTED LEGGINGS'
		});
		await items.archive(old.id);
		const summary = await importRows(items, rows(), { category: 'bottoms' });
		expect(summary.skipped).toBe(1);
		expect(summary.created).toBe(2);
	});

	it('does not match the same name in another category', async () => {
		const { items } = createFakeServices();
		await importRows(items, rows(), { category: 'bottoms' });
		const other = await importRows(items, rows(), { category: 'tops' });
		expect(other.created).toBe(3);
	});

	it('skips a name that repeats inside one file', async () => {
		const { items } = createFakeServices();
		const two = [rows()[0], { ...rows()[0], line: 99 }];
		const summary = await importRows(items, two, { category: 'bottoms' });
		expect(summary).toMatchObject({ created: 1, skipped: 1 });
	});

	it('puts a row in the location it names, makes an unknown one, and uses the default', async () => {
		const { items, locations } = createFakeServices();
		const bin = await locations.create('Storage bin');
		const text = `## Jeans

| Item | Location    |
| ---- | ----------- |
| A    | storage BIN |
| B    | Cabin       |
| C    | cabin       |
| D    |             |
`;
		const parsed = parseWardrobeMarkdown(text);
		expect(parsed.warnings).toEqual([]);
		await importRows(items, parsed.rows, { category: 'bottoms', locations });
		const cabin = (await locations.list()).find((entry) => entry.name === 'Cabin');
		const closet = await locations.getDefault();
		const where = Object.fromEntries(
			(await items.search({})).map((item) => [item.name, item.locationId])
		);
		expect(where).toEqual({ A: bin.id, B: cabin?.id, C: cabin?.id, D: closet.id });
	});

	it('makes nothing in a dry run, but counts what it would make', async () => {
		const { items } = createFakeServices();
		const summary = await importRows(items, rows(), { category: 'bottoms', dryRun: true });
		expect(summary.created).toBe(3);
		expect(await items.count()).toBe(0);
	});

	it('counts a bad row as failed and still imports the others', async () => {
		const { items } = createFakeServices();
		const bad = { ...rows()[0], line: 50, name: 'x'.repeat(201) };
		const summary = await importRows(items, [bad, ...rows()], { category: 'bottoms' });
		expect(summary).toMatchObject({ created: 3, failed: 1 });
		expect(summary.results[0]).toMatchObject({ line: 50, outcome: 'failed' });
		expect(await items.count()).toBe(3);
	});

	it('stops with the error when search is not implemented and it is not a dry run', async () => {
		const stub = notImplemented();
		await expect(importRows(stub, rows(), { category: 'bottoms' })).rejects.toBeInstanceOf(
			NotImplementedError
		);
	});

	it('skips the exists check with one warning in a dry run when search is not implemented', async () => {
		const summary = await importRows(notImplemented(), rows(), {
			category: 'bottoms',
			dryRun: true
		});
		expect(summary.created).toBe(3);
		expect(summary.warnings).toHaveLength(1);
	});
});

function notImplemented(): ItemService {
	const fail = () => Promise.reject(new NotImplementedError('items.search'));
	return { search: fail, create: fail } as unknown as ItemService;
}
