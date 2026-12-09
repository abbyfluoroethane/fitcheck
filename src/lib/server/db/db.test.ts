import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createTestDb } from '../testing/db';
import { openDb, schema } from './index';

describe('database', () => {
	it('applies the migrations and enforces foreign keys', () => {
		const db = createTestDb();
		const tables = db
			.all<{ name: string }>(sql`select name from sqlite_master where type = 'table'`)
			.map((row) => row.name);
		expect(tables).toEqual(expect.arrayContaining(['item', 'photo', 'tag', 'item_tag']));
		expect(db.get<{ foreign_keys: number }>(sql`pragma foreign_keys`)?.foreign_keys).toBe(1);

		expect(() =>
			db
				.insert(schema.photo)
				.values({
					id: 'p1',
					itemId: 'missing',
					originalPath: 'a',
					thumbPath: 'b',
					mcpPath: 'c',
					createdAt: new Date().toISOString()
				})
				.run()
		).toThrow();
	});

	it('rejects a category that is not in the list', () => {
		const db = createTestDb();
		const now = new Date().toISOString();
		expect(() =>
			db.run(
				sql`insert into item (id, category, section, name, created_at, updated_at) values ('i1', 'hats', 'Caps', 'Cap', ${now}, ${now})`
			)
		).toThrow();
	});
});

describe('migration 0003: split categories and the color palette', () => {
	/** A database file at migration 0002, with one old item that has a photo and a tag. */
	function oldDatabase() {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-mig-'));
		const old = path.join(dir, 'drizzle');
		fs.mkdirSync(path.join(old, 'meta'), { recursive: true });
		const journal = JSON.parse(fs.readFileSync('drizzle/meta/_journal.json', 'utf8')) as {
			entries: { tag: string }[];
		};
		journal.entries = journal.entries.slice(0, 3);
		fs.writeFileSync(path.join(old, 'meta/_journal.json'), JSON.stringify(journal));
		for (const entry of journal.entries) {
			fs.copyFileSync(`drizzle/${entry.tag}.sql`, path.join(old, `${entry.tag}.sql`));
		}
		const file = path.join(dir, 'fitcheck.db');
		const db = openDb(file, old);
		const t = '2026-12-01T00:00:00.000Z';
		const add = (id: string, section: string, color: string, second: string | null) =>
			db.run(
				sql`insert into item (id, category, section, name, color, color_secondary, created_at, updated_at)
				values (${id}, 'underwear_accessories', ${section}, ${id}, ${color}, ${second}, ${t}, ${t})`
			);
		add('bag', 'Bags', 'Grey', 'Teal');
		add('pjs', 'Sleepwear and loungewear', 'navy', null);
		add('tights', 'Tights and hosiery', '', null);
		db.run(
			sql`insert into photo (id, item_id, original_path, thumb_path, mcp_path, is_primary, created_at)
			values ('p1', 'bag', 'a', 'b', 'c', 1, ${t})`
		);
		db.run(sql`insert into tag (id, name) values (1, 'work')`);
		db.run(sql`insert into item_tag (item_id, tag_id) values ('bag', 1)`);
		return file;
	}

	it('keeps photos and tags, moves each item and maps the colors', () => {
		const db = openDb(oldDatabase(), path.resolve('drizzle'));
		const items = db.all<{
			id: string;
			category: string;
			color: string;
			color_secondary: string | null;
			notes: string;
		}>(sql`select id, category, color, color_secondary, notes from item order by id`);
		expect(items).toEqual([
			{
				id: 'bag',
				category: 'accessories',
				color: 'gray',
				color_secondary: null,
				notes: '\nSecond color was: Teal'
			},
			{ id: 'pjs', category: 'sleep_lounge', color: 'navy', color_secondary: null, notes: '' },
			{ id: 'tights', category: 'underwear', color: '', color_secondary: null, notes: '' }
		]);
		expect(db.all(sql`select id from photo`)).toEqual([{ id: 'p1' }]);
		// Migration 0004: every item gets quantity 1, and tights start as pairs.
		expect(db.all(sql`select id, quantity, unit from item order by id`)).toEqual([
			{ id: 'bag', quantity: 1, unit: 'each' },
			{ id: 'pjs', quantity: 1, unit: 'each' },
			{ id: 'tights', quantity: 1, unit: 'pair' }
		]);
		expect(db.all(sql`select item_id from item_tag`)).toEqual([{ item_id: 'bag' }]);
		expect(db.get<{ foreign_keys: number }>(sql`pragma foreign_keys`)?.foreign_keys).toBe(1);
	});
});
