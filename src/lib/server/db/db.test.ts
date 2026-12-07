import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createTestDb } from '../testing/db';
import { schema } from './index';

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
