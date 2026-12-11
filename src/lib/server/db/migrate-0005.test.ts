// The 0005 migration on a database from before it: items get a group and an owner.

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

/** A database file migrated up to 0004, with one item, one tag and the given settings. */
function oldDatabase(settings: Record<string, string>): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-migrate-'));
	dirs.push(dir);
	const old = path.join(dir, 'drizzle');
	fs.cpSync(path.resolve('drizzle'), old, { recursive: true });
	fs.rmSync(path.join(old, '0005_multi_user_variants.sql'));
	const journalPath = path.join(old, 'meta', '_journal.json');
	const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entry) => entry.idx < 5);
	fs.writeFileSync(journalPath, JSON.stringify(journal));
	const file = path.join(dir, 'fitcheck.db');
	openDb(file, old);

	const sqlite = new Database(file);
	const now = '2026-01-01T00:00:00.000Z';
	sqlite
		.prepare(
			"insert into item (id, category, section, name, created_at, updated_at) values ('A1', 'tops', 'T-shirts', 'Tee', ?, ?)"
		)
		.run(now, now);
	sqlite.prepare("insert into tag (name) values ('work')").run();
	sqlite.prepare("insert into item_tag (item_id, tag_id) values ('A1', 1)").run();
	for (const [key, value] of Object.entries(settings)) {
		sqlite
			.prepare('insert into setting (key, value, updated_at) values (?, ?, ?)')
			.run(key, value, now);
	}
	sqlite.close();
	return file;
}

describe('migration 0005', () => {
	it('puts each item in its own group and gives it to the first stored admin', () => {
		const file = oldDatabase({ OIDC_ALLOWED_SUBS: ' sub-1 , sub-2' });
		openDb(file, path.resolve('drizzle'));
		const db = new Database(file, { readonly: true });
		const row = db.prepare('select group_id, owner_id, model from item').get();
		expect(row).toEqual({ group_id: 'A1', owner_id: 'sub-1', model: null });
		expect(db.prepare('select owner_id, name from tag').get()).toEqual({
			owner_id: 'sub-1',
			name: 'work'
		});
		db.close();
	});

	it('leaves the owner empty when no admin is stored', () => {
		const file = oldDatabase({});
		openDb(file, path.resolve('drizzle'));
		const db = new Database(file, { readonly: true });
		expect(db.prepare('select owner_id from item').get()).toEqual({ owner_id: '' });
		db.close();
	});
});
