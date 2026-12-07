import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NotImplementedError } from '../errors';
import type { ItemService } from '../items';
import { createFakeServices } from '../testing/fakes';
import { parseCliArgs, runCli } from './cli';
import { OUTLINE_EXPORT } from './fixture';

let dir: string;
let file: string;
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-import-'));
	file = path.join(dir, 'bottoms.md');
	fs.writeFileSync(file, OUTLINE_EXPORT);
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function run(args: string[], items: () => ItemService = () => createFakeServices().items) {
	const out: string[] = [];
	const err: string[] = [];
	return runCli(args, { out: (l) => out.push(l), err: (l) => err.push(l) }, items).then((code) => ({
		code,
		out: out.join('\n'),
		err: err.join('\n')
	}));
}

describe('parseCliArgs', () => {
	it('reads the file, the category and the flag', () => {
		expect(parseCliArgs(['a.md', '--category', 'tops', '--dry-run'])).toEqual({
			file: 'a.md',
			category: 'tops',
			dryRun: true
		});
	});

	it.each([
		[[]],
		[['a.md']],
		[['a.md', '--category', 'hats']],
		[['a.md', 'b.md', '--category', 'tops']],
		[['a.md', '--category', 'tops', '--nope']]
	])('throws for %j', (args) => {
		expect(() => parseCliArgs(args)).toThrow();
	});
});

describe('runCli', () => {
	it('gives exit code 2 and the usage for a bad argument, and does not open the services', async () => {
		const result = await run(['--category', 'tops'], () => {
			throw new Error('services opened');
		});
		expect(result.code).toBe(2);
		expect(result.err).toContain('Usage:');
	});

	it('gives exit code 2 for a file that does not exist', async () => {
		const result = await run([path.join(dir, 'none.md'), '--category', 'tops']);
		expect(result.code).toBe(2);
		expect(result.err).toContain('Cannot read');
	});

	it('imports and prints a summary', async () => {
		const result = await run([file, '--category', 'bottoms']);
		expect(result.code).toBe(0);
		expect(result.out).toContain('Rows read: 3');
		expect(result.out).toContain('Items made: 3');
	});

	it('prints what a dry run would do', async () => {
		const result = await run([file, '--category', 'bottoms', '--dry-run']);
		expect(result.code).toBe(0);
		expect(result.out).toContain('would add: Leggings / Printed leggings');
		expect(result.out).toContain('Dry run. Nothing was written.');
	});

	it('exits 1 after it tries every row when a row fails', async () => {
		fs.writeFileSync(file, `## Tops\n\n| Item |\n| --- |\n| ${'x'.repeat(201)} |\n| Tee |\n`);
		const result = await run([file, '--category', 'tops']);
		expect(result.code).toBe(1);
		expect(result.out).toContain('Items made: 1');
		expect(result.out).toContain('Rows failed: 1');
	});

	it('exits 1 with a plain message for a table before a heading', async () => {
		fs.writeFileSync(file, '| Item |\n| --- |\n| Tee |\n');
		const result = await run([file, '--category', 'tops']);
		expect(result.code).toBe(1);
		expect(result.err).toContain('Import stopped. Line 1');
	});

	it('prints "not implemented" with no stack trace for the stub service', async () => {
		const stub = { search: () => Promise.reject(new NotImplementedError('items.search')) };
		const result = await run([file, '--category', 'bottoms'], () => stub as unknown as ItemService);
		expect(result.code).toBe(1);
		expect(result.err).toContain('not implemented: items.search');
		expect(result.err).not.toContain(' at ');
	});
});
