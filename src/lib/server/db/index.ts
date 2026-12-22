// The database client. Only the services use it.
// Routes and MCP tools call the services (see src/lib/server/services.ts).

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { monotonicFactory } from 'ulid';
import { DEFAULT_LOCATION_NAME } from '../../shared/locations';
import { parseLegacySize } from '../../shared/sizes';
import { parseLegacyStyle, STYLE_FIELDS } from '../../shared/styles';
import type { Category } from '../../shared/types';
import { getBaseEnv } from '../env';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema>;
export { schema };

/**
 * Opens a database and applies all migrations that it does not have yet.
 * `file` is a path, or ':memory:' for a database that lives in memory (tests).
 */
export function openDb(file: string, migrationsDir: string = getBaseEnv().migrationsDir): Db {
	if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
	const sqlite = new Database(file);
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('busy_timeout = 5000');
	const db = drizzle(sqlite, { schema });
	// Foreign keys stay off while the migrations run. A migration that rebuilds a table drops the
	// old one, and with foreign keys on that drop deletes the rows that reference it (photos and
	// tags cascade). The PRAGMA in the migration file does nothing, because the migrator runs in
	// a transaction. So turn them off here, and check every reference after.
	sqlite.pragma('foreign_keys = OFF');
	migrate(db, { migrationsFolder: migrationsDir });
	const broken = sqlite.pragma('foreign_key_check') as unknown[];
	if (broken.length > 0) {
		throw new Error(
			`The migrations left ${broken.length} broken references. See foreign_key_check.`
		);
	}
	sqlite.pragma('foreign_keys = ON');
	backfillSizes(sqlite);
	backfillStyles(sqlite);
	backfillLocations(sqlite);
	return db;
}

/**
 * Gives a size system to each size from before size systems (the 0006 migration). It reads the
 * text with parseLegacySize, the same rule the services use for a size with no system. Text that
 * it cannot read becomes the system "other", unchanged. Runs at each open, and does nothing
 * when every size has a system.
 */
export function backfillSizes(sqlite: Database.Database): number {
	// A database migrated only part of the way (tests of older migrations) has no column yet.
	const columns = sqlite.pragma('table_info(item)') as { name: string }[];
	if (!columns.some((column) => column.name === 'size_system')) return 0;
	const rows = sqlite
		.prepare(
			'select id, category, section, size from item where size_system is null and size is not null'
		)
		.all() as { id: string; category: Category; section: string; size: string }[];
	if (rows.length === 0) return 0;
	const update = sqlite.prepare(
		'update item set size_system = ?, size = ?, size_width = ? where id = ?'
	);
	sqlite.transaction(() => {
		for (const row of rows) {
			const fields = parseLegacySize(row.category, row.section, row.size);
			update.run(fields.sizeSystem, fields.size, fields.sizeWidth, row.id);
		}
	})();
	return rows.length;
}

const STYLE_COLUMNS: Record<(typeof STYLE_FIELDS)[number], string> = {
	fit: 'fit',
	cut: 'cut',
	rise: 'rise',
	length: 'length',
	inseam: 'inseam',
	silhouette: 'silhouette',
	neckline: 'neckline',
	sleeve: 'sleeve',
	heel: 'heel',
	heelShape: 'heel_shape',
	heelHeight: 'heel_height',
	platformHeight: 'platform_height'
};

/**
 * Reads the free fit text from before style fields (the 0007 migration moved it to fit_notes)
 * with parseLegacyStyle, the same rule as the markdown import. It runs one time: only while the
 * setting styles_backfill_pending exists, which the migration writes and this deletes. A fit note
 * that a user writes later is never parsed. Gives the number of rows that changed.
 */
export function backfillStyles(sqlite: Database.Database): number {
	const pending = sqlite
		.prepare("select 1 from setting where key = 'styles_backfill_pending'")
		.get();
	if (!pending) return 0;
	const rows = sqlite
		.prepare('select id, category, section, fit_notes from item where fit_notes is not null')
		.all() as { id: string; category: Category; section: string; fit_notes: string }[];
	let changed = 0;
	sqlite.transaction(() => {
		for (const row of rows) {
			const parsed = parseLegacyStyle(row.category, row.section, row.fit_notes);
			const entries = Object.entries(parsed.fields) as [keyof typeof STYLE_COLUMNS, unknown][];
			if (entries.length === 0) continue;
			const sets = entries.map(([field]) => `${STYLE_COLUMNS[field]} = ?`);
			sqlite
				.prepare(`update item set ${sets.join(', ')}, fit_notes = ? where id = ?`)
				.run(...entries.map(([, value]) => value), parsed.notes, row.id);
			changed += 1;
		}
		sqlite.prepare("delete from setting where key = 'styles_backfill_pending'").run();
	})();
	return changed;
}

/**
 * Puts every item in a location, one time after the 0012 migration: only while the setting
 * locations_backfill_pending exists, which the migration writes and this deletes. Each owner who
 * has items gets one default location, `Closet`, with all of their items, archived ones too. An
 * owner who has a default location already keeps it, so a second run changes nothing. Items with
 * no owner yet ('') stay with no location: adoptUnowned (items.ts) puts them in the default
 * location of the user who adopts them. Gives the count of items that got a location.
 */
export function backfillLocations(sqlite: Database.Database): number {
	const pending = sqlite
		.prepare("select 1 from setting where key = 'locations_backfill_pending'")
		.get();
	if (!pending) return 0;
	const newId = monotonicFactory();
	const owners = sqlite
		.prepare(
			"select distinct owner_id as ownerId from item where owner_id <> '' and location_id is null"
		)
		.all() as { ownerId: string }[];
	const findDefault = sqlite.prepare(
		'select id from location where owner_id = ? and is_default = 1 and archived_at is null'
	);
	const insert = sqlite.prepare(
		'insert into location (id, owner_id, name, sort_order, is_default, created_at) values (?, ?, ?, 0, 1, ?)'
	);
	const assign = sqlite.prepare(
		'update item set location_id = ? where owner_id = ? and location_id is null'
	);
	let changed = 0;
	sqlite.transaction(() => {
		const stamp = new Date().toISOString();
		for (const { ownerId } of owners) {
			let id = (findDefault.get(ownerId) as { id: string } | undefined)?.id;
			if (!id) {
				id = newId();
				insert.run(id, ownerId, DEFAULT_LOCATION_NAME, stamp);
			}
			changed += assign.run(id, ownerId).changes;
		}
		sqlite.prepare("delete from setting where key = 'locations_backfill_pending'").run();
	})();
	return changed;
}

let shared: Db | null = null;

/** The database of this process, at DATABASE_PATH. The first call opens and migrates it. */
export function getDb(): Db {
	shared ??= openDb(getBaseEnv().databasePath);
	return shared;
}
