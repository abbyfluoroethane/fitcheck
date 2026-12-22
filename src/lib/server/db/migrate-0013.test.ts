// The 0013 migration: wear is clean or dirty. Each worn item becomes dirty, and the rebuild of
// the item table keeps every other column, the photos and the tags.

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

const NOW = '2026-01-01T00:00:00.000Z';

/** The items of the old database: id, wear, last worn date, archived. */
const ROWS: [id: string, wear: string, lastWornAt: string | null, archived: boolean][] = [
	['I0', 'clean', null, false],
	['I1', 'worn', '2026-03-04', false],
	['I2', 'dirty', '2026-03-05', false],
	['I3', 'clean', '2026-02-01', false],
	['I4', 'worn', '2026-01-15', true]
];

/** A database file migrated up to 0012, with a location, items in each wear state, photos and tags. */
function oldDatabase(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-migrate-'));
	dirs.push(dir);
	const old = path.join(dir, 'drizzle');
	fs.cpSync(path.resolve('drizzle'), old, { recursive: true });
	const journalPath = path.join(old, 'meta', '_journal.json');
	const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entry) => entry.idx < 13);
	fs.writeFileSync(journalPath, JSON.stringify(journal));
	const file = path.join(dir, 'fitcheck.db');
	openDb(file, old);

	const sqlite = new Database(file);
	sqlite.pragma('foreign_keys = ON');
	sqlite
		.prepare(
			"insert into location (id, owner_id, name, sort_order, is_default, created_at) values ('L0', 'me', 'Closet', 0, 1, ?)"
		)
		.run(NOW);
	sqlite.prepare("insert into tag (id, owner_id, name) values (1, 'me', 'summer')").run();
	const item = sqlite.prepare(
		`insert into item (id, owner_id, group_id, category, section, name, brand, model, color,
			color_secondary, size_system, size, fit, fit_notes, cut, inseam, fit_status,
			fit_status_source, quantity, unit, status, location_id, wear, last_worn_at, notes,
			acquired_on, archived_at, created_at, updated_at)
		values (?, 'me', 'I0', 'bottoms', 'Jeans', 'Straight jeans', 'Levi''s', '501', 'blue',
			'white', 'waist', '32', 'regular', 'Long in the leg', 'straight', 32.5, 'fits',
			'manual', 2, 'pair', 'love', 'L0', ?, ?, 'A note', '2025-06-01', ?, ?, ?)`
	);
	const photo = sqlite.prepare(
		`insert into photo (id, item_id, original_path, thumb_path, mcp_path, is_primary, created_at)
		values (?, ?, ?, ?, ?, 1, ?)`
	);
	const itemTag = sqlite.prepare('insert into item_tag (item_id, tag_id) values (?, 1)');
	for (const [id, wear, lastWornAt, archived] of ROWS) {
		item.run(id, wear, lastWornAt, archived ? NOW : null, NOW, NOW);
		photo.run(`P${id}`, id, `${id}/original.jpg`, `${id}/thumb.webp`, `${id}/mcp.webp`, NOW);
		itemTag.run(id);
	}
	sqlite.close();
	return file;
}

type Row = Record<string, unknown>;

function read(file: string) {
	const db = new Database(file, { readonly: true });
	const state = {
		items: db.prepare('select * from item order by id').all() as Row[],
		photos: db.prepare('select * from photo order by id').all() as Row[],
		itemTags: db.prepare('select * from item_tag order by item_id').all() as Row[],
		tags: db.prepare('select * from tag order by id').all() as Row[],
		locations: db.prepare('select * from location order by id').all() as Row[],
		indexes: (
			db
				.prepare("select name from sqlite_master where type = 'index' and tbl_name = 'item'")
				.all() as { name: string }[]
		)
			.map((row) => row.name)
			.filter((name) => !name.startsWith('sqlite_'))
			.sort(),
		broken: db.pragma('foreign_key_check') as unknown[]
	};
	db.close();
	return state;
}

describe('migration 0013', () => {
	it('turns worn into dirty and keeps every other column, the photos and the tags', () => {
		const file = oldDatabase();
		const before = read(file);
		expect(before.items.map((row) => row.wear)).toEqual([
			'clean',
			'worn',
			'dirty',
			'clean',
			'worn'
		]);

		openDb(file, path.resolve('drizzle'));
		const after = read(file);

		expect(after.items.map((row) => [row.id, row.wear, row.last_worn_at])).toEqual([
			['I0', 'clean', null],
			['I1', 'dirty', '2026-03-04'],
			['I2', 'dirty', '2026-03-05'],
			['I3', 'clean', '2026-02-01'],
			['I4', 'dirty', '2026-01-15']
		]);
		// Every column but wear is equal, in the same column order.
		expect(after.items).toEqual(
			before.items.map((row) => ({ ...row, wear: row.wear === 'worn' ? 'dirty' : row.wear }))
		);
		expect(Object.keys(after.items[0])).toEqual(Object.keys(before.items[0]));
		expect(after.items[0]).toMatchObject({ brand: "Levi's", inseam: 32.5, location_id: 'L0' });

		expect(after.photos).toHaveLength(ROWS.length);
		expect(after.photos).toEqual(before.photos);
		expect(after.itemTags).toHaveLength(ROWS.length);
		expect(after.itemTags).toEqual(before.itemTags);
		expect(after.tags).toEqual(before.tags);
		expect(after.locations).toEqual(before.locations);
		expect(after.indexes).toEqual(before.indexes);
		expect(after.broken).toEqual([]);
	});

	it('keeps the foreign keys of the item table and takes only clean or dirty', () => {
		const file = oldDatabase();
		openDb(file, path.resolve('drizzle'));
		const db = new Database(file);
		db.pragma('foreign_keys = ON');
		expect(() => db.prepare("update item set wear = 'worn' where id = 'I0'").run()).toThrow(
			/CHECK/
		);
		expect(() =>
			db.prepare("update item set location_id = 'nowhere' where id = 'I0'").run()
		).toThrow(/FOREIGN KEY/);
		// A photo and a tag still follow their item.
		db.prepare("delete from item where id = 'I4'").run();
		expect(db.prepare("select count(*) as n from photo where item_id = 'I4'").get()).toEqual({
			n: 0
		});
		expect(db.prepare("select count(*) as n from item_tag where item_id = 'I4'").get()).toEqual({
			n: 0
		});
		expect(db.prepare('select count(*) as n from photo').get()).toEqual({ n: ROWS.length - 1 });
		db.close();
	});

	it('changes nothing on a second open', () => {
		const file = oldDatabase();
		openDb(file, path.resolve('drizzle'));
		const state = read(file);
		openDb(file, path.resolve('drizzle'));
		expect(read(file)).toEqual(state);
	});
});
