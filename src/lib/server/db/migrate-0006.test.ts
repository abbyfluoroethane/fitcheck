// The 0006 migration and backfillSizes on a database from before size systems.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from './index';

const dirs: string[] = [];
afterEach(() => {
	for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** A database file migrated up to 0005, with items of the given category, section and size. */
function oldDatabase(rows: [string, string, string | null][]): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-migrate-'));
	dirs.push(dir);
	const old = path.join(dir, 'drizzle');
	fs.cpSync(path.resolve('drizzle'), old, { recursive: true });
	fs.rmSync(path.join(old, '0006_size_systems.sql'));
	const journalPath = path.join(old, 'meta', '_journal.json');
	const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entry) => entry.idx < 6);
	fs.writeFileSync(journalPath, JSON.stringify(journal));
	const file = path.join(dir, 'fitcheck.db');
	openDb(file, old);

	const sqlite = new Database(file);
	const now = '2026-01-01T00:00:00.000Z';
	const insert = sqlite.prepare(
		"insert into item (id, owner_id, group_id, category, section, name, size, created_at, updated_at) values (?, 'me', ?, ?, ?, 'Item', ?, ?, ?)"
	);
	rows.forEach(([category, section, size], index) => {
		const id = `I${String(index).padStart(2, '0')}`;
		insert.run(id, id, category, section, size, now, now);
	});
	sqlite.close();
	return file;
}

describe('migration 0006', () => {
	it('gives every old size a system, and keeps the text of the ones it cannot read', () => {
		const file = oldDatabase([
			['tops', 'Long sleeves and turtlenecks', 'XL'],
			['tops', 'Long sleeves and turtlenecks', 'XXL'],
			['tops', 'T-shirts', "Men's XXL"],
			['bottoms', 'Pants and trousers', '22 Plus'],
			['bottoms', 'Pants and trousers', '24 Plus'],
			['shoes', 'Flats and Mary Janes', '13'],
			['shoes', 'Flats and Mary Janes', "Women's 13"],
			['underwear', 'Tights and hosiery', '3X-4X'],
			['tops', 'T-shirts', null]
		]);
		openDb(file, path.resolve('drizzle'));
		const db = new Database(file, { readonly: true });
		const rows = db
			.prepare('select size_system, size, size_width from item order by id')
			.all()
			.map((row) => Object.values(row as Record<string, unknown>));
		expect(rows).toEqual([
			['unisex', 'XL', null],
			['unisex', '2XL', null],
			['unisex', '2XL', null],
			['womens_plus_numeric', '22W', null],
			['womens_plus_numeric', '24W', null],
			['womens_shoe', '13', null],
			['womens_shoe', '13', null],
			['other', '3X-4X', null],
			[null, null, null]
		]);
		db.close();
		// A second open finds nothing to do.
		openDb(file, path.resolve('drizzle'));
	});
});
