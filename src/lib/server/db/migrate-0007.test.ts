// The 0007 migration and backfillStyles on a database from before style fields.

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

/** A database file migrated up to 0006, with items of the given category, section and fit. */
function oldDatabase(rows: [string, string, string | null][]): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-migrate-'));
	dirs.push(dir);
	const old = path.join(dir, 'drizzle');
	fs.cpSync(path.resolve('drizzle'), old, { recursive: true });
	fs.rmSync(path.join(old, '0007_style_fields.sql'));
	const journalPath = path.join(old, 'meta', '_journal.json');
	const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entry) => entry.idx < 7);
	fs.writeFileSync(journalPath, JSON.stringify(journal));
	const file = path.join(dir, 'fitcheck.db');
	openDb(file, old);

	const sqlite = new Database(file);
	const now = '2026-01-01T00:00:00.000Z';
	const insert = sqlite.prepare(
		"insert into item (id, owner_id, group_id, category, section, name, fit, created_at, updated_at) values (?, 'me', ?, ?, ?, 'Item', ?, ?, ?)"
	);
	rows.forEach(([category, section, fit], index) => {
		const id = `I${String(index).padStart(2, '0')}`;
		insert.run(id, id, category, section, fit, now, now);
	});
	sqlite.close();
	return file;
}

const COLUMNS =
	'fit, fit_notes, cut, rise, length, inseam, heel, heel_shape, heel_height, platform_height';

function readRows(file: string) {
	const db = new Database(file, { readonly: true });
	const rows = db.prepare(`select ${COLUMNS} from item order by id`).all() as Record<
		string,
		unknown
	>[];
	db.close();
	// Only the columns that are set, so each expectation stays short.
	return rows.map((row) =>
		Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null))
	);
}

describe('migration 0007', () => {
	it('moves each fit text into style fields and keeps what it cannot read', () => {
		const file = oldDatabase([
			['tops', 'Long sleeves and turtlenecks', 'Regular fit'],
			['tops', 'Long sleeves and turtlenecks', 'A bit loose'],
			['bottoms', 'Jeans', 'High rise, straight leg'],
			['bottoms', 'Shorts', 'Mid rise, 5 in inseam'],
			['dresses_skirts', 'Skirts', 'Above the knee'],
			['shoes', 'Heels', '2 in heel'],
			['shoes', 'Flats and Mary Janes', '1.3 in platform, 2.7 in block heel'],
			['outerwear', 'Blazers and vests', 'Lapel collar, flap pockets, two-button closure'],
			['outerwear', 'Blazers and vests', 'Shapeless on her'],
			['tops', 'T-shirts', null],
			['tops', 'T-shirts', '  ']
		]);
		openDb(file, path.resolve('drizzle'));
		expect(readRows(file)).toEqual([
			{ fit: 'regular' },
			{ fit: 'relaxed' },
			{ rise: 'high', cut: 'straight' },
			{ rise: 'mid', inseam: 5 },
			{ length: 'above_knee' },
			{ heel: 'low', heel_height: 2 },
			{ heel: 'mid', heel_shape: 'block', heel_height: 2.7, platform_height: 1.3 },
			{ fit_notes: 'Lapel collar, flap pockets, two-button closure' },
			{ fit_notes: 'Shapeless on her' },
			{},
			{ fit_notes: '  ' }
		]);
	});

	it('parses one time: a fit note written later stays as it is', () => {
		const file = oldDatabase([['tops', 'T-shirts', 'Loose']]);
		openDb(file, path.resolve('drizzle'));
		const db = new Database(file);
		db.prepare("update item set fit = null, fit_notes = 'Tight' where id = 'I00'").run();
		db.close();
		openDb(file, path.resolve('drizzle'));
		expect(readRows(file)).toEqual([{ fit_notes: 'Tight' }]);
		const check = new Database(file, { readonly: true });
		expect(
			check.prepare("select count(*) as n from setting where key = 'styles_backfill_pending'").get()
		).toEqual({ n: 0 });
		check.close();
	});
});
