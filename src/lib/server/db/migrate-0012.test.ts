// The 0012 migration and backfillLocations: each owner gets one Closet with all of their items.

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

/** A database file migrated up to 0011, with items of the given owner and archived state. */
function oldDatabase(rows: [owner: string, archived: boolean][]): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-migrate-'));
	dirs.push(dir);
	const old = path.join(dir, 'drizzle');
	fs.cpSync(path.resolve('drizzle'), old, { recursive: true });
	const journalPath = path.join(old, 'meta', '_journal.json');
	const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entry) => entry.idx < 12);
	fs.writeFileSync(journalPath, JSON.stringify(journal));
	const file = path.join(dir, 'fitcheck.db');
	openDb(file, old);

	const sqlite = new Database(file);
	const now = '2026-01-01T00:00:00.000Z';
	const insert = sqlite.prepare(
		"insert into item (id, owner_id, group_id, category, section, name, status, archived_at, created_at, updated_at) values (?, ?, ?, 'tops', 'T-shirts', 'Tee', 'love', ?, ?, ?)"
	);
	rows.forEach(([owner, archived], index) => {
		insert.run(`I${index}`, owner, `I${index}`, archived ? now : null, now, now);
	});
	sqlite.close();
	return file;
}

interface State {
	locations: { id: string; owner_id: string; name: string; is_default: number }[];
	items: { id: string; owner_id: string; location_id: string | null; wear: string }[];
	pending: number;
}

function read(file: string): State {
	const db = new Database(file, { readonly: true });
	const state: State = {
		locations: db
			.prepare('select id, owner_id, name, is_default from location order by owner_id')
			.all() as State['locations'],
		items: db
			.prepare('select id, owner_id, location_id, wear from item order by id')
			.all() as State['items'],
		pending: (
			db
				.prepare("select count(*) as n from setting where key = 'locations_backfill_pending'")
				.get() as { n: number }
		).n
	};
	db.close();
	return state;
}

describe('migration 0012', () => {
	it('gives each owner one Closet with all of their items, and a second open changes nothing', () => {
		const file = oldDatabase([
			['me', false],
			['me', true],
			['you', false],
			['me', false],
			['', false]
		]);
		openDb(file, path.resolve('drizzle'));
		const state = read(file);
		expect(state.pending).toBe(0);
		expect(state.locations.map((entry) => [entry.owner_id, entry.name, entry.is_default])).toEqual([
			['me', 'Closet', 1],
			['you', 'Closet', 1]
		]);
		const [mine, yours] = state.locations.map((entry) => entry.id);
		expect(state.items.map((entry) => [entry.id, entry.location_id, entry.wear])).toEqual([
			['I0', mine, 'clean'],
			['I1', mine, 'clean'],
			['I2', yours, 'clean'],
			['I3', mine, 'clean'],
			// No owner yet: adoptUnowned places it later.
			['I4', null, 'clean']
		]);

		openDb(file, path.resolve('drizzle'));
		expect(read(file)).toEqual(state);
	});

	it('keeps the status and other fields through the table rebuild', () => {
		const file = oldDatabase([['me', false]]);
		openDb(file, path.resolve('drizzle'));
		const db = new Database(file);
		expect(
			db.prepare('select status, name, last_worn_at from item').get() as Record<string, unknown>
		).toEqual({ status: 'love', name: 'Tee', last_worn_at: null });
		expect(() => db.prepare("update item set wear = 'muddy'").run()).toThrow(/CHECK/);
		db.prepare("update item set wear = 'dirty'").run();
		db.close();
	});
});
