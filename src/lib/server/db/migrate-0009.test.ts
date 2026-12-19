// The 0009 migration: the fit value "tight" becomes "fitted".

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

/** A database file migrated up to 0008, with items of the given category, section, group and fit. */
function oldDatabase(rows: [string, string, string, string | null][]): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitcheck-migrate-'));
	dirs.push(dir);
	const old = path.join(dir, 'drizzle');
	fs.cpSync(path.resolve('drizzle'), old, { recursive: true });
	const journalPath = path.join(old, 'meta', '_journal.json');
	const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
		entries: { idx: number }[];
	};
	journal.entries = journal.entries.filter((entry) => entry.idx < 9);
	fs.writeFileSync(journalPath, JSON.stringify(journal));
	const file = path.join(dir, 'fitcheck.db');
	openDb(file, old);

	const sqlite = new Database(file);
	const now = '2026-01-01T00:00:00.000Z';
	const insert = sqlite.prepare(
		"insert into item (id, owner_id, group_id, category, section, name, fit, created_at, updated_at) values (?, 'me', ?, ?, ?, 'Item', ?, ?, ?)"
	);
	rows.forEach(([category, section, group, fit], index) => {
		insert.run(`I${index}`, group, category, section, fit, now, now);
	});
	sqlite.close();
	return file;
}

function fits(file: string): (string | null)[] {
	const db = new Database(file, { readonly: true });
	const rows = db.prepare('select fit from item order by id').all() as { fit: string | null }[];
	db.close();
	return rows.map((row) => row.fit);
}

describe('migration 0009', () => {
	it('renames tight to fitted on every item, and leaves the other values', () => {
		const file = oldDatabase([
			['tops', 'T-shirts', 'G0', 'tight'],
			['bottoms', 'Leggings', 'G1', 'tight'],
			['bottoms', 'Shorts', 'G2', 'tight'],
			['dresses_skirts', 'Skirts', 'G3', 'tight'],
			// A variant of the skirt, with its own fit.
			['dresses_skirts', 'Skirts', 'G3', 'loose'],
			['dresses_skirts', 'Dresses', 'G5', 'tight'],
			['tops', 'T-shirts', 'G6', 'regular'],
			['tops', 'T-shirts', 'G7', null]
		]);
		openDb(file, path.resolve('drizzle'));
		expect(fits(file)).toEqual([
			'fitted',
			'fitted',
			'fitted',
			'fitted',
			// 0011 then renames loose to relaxed.
			'relaxed',
			'fitted',
			'regular',
			null
		]);
		const db = new Database(file, { readonly: true });
		expect(db.prepare("select count(*) as n from item where fit = 'tight'").get()).toEqual({
			n: 0
		});
		db.close();
	});
});

describe('migration 0011', () => {
	it('renames loose to relaxed, after 0009 renamed tight to fitted', () => {
		const file = oldDatabase([
			['tops', 'T-shirts', 'G0', 'loose'],
			['bottoms', 'Shorts', 'G1', 'loose'],
			['tops', 'T-shirts', 'G2', 'tight'],
			['tops', 'T-shirts', 'G3', 'oversized'],
			['tops', 'T-shirts', 'G4', null]
		]);
		openDb(file, path.resolve('drizzle'));
		expect(fits(file)).toEqual(['relaxed', 'relaxed', 'fitted', 'oversized', null]);
		// A second open changes nothing.
		openDb(file, path.resolve('drizzle'));
		expect(fits(file)).toEqual(['relaxed', 'relaxed', 'fitted', 'oversized', null]);
	});
});
