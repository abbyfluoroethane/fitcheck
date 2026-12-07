// The database client. Only the item service and the photo service use it.
// Routes and MCP tools call the services (see src/lib/server/services.ts).

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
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
	sqlite.pragma('foreign_keys = ON');
	sqlite.pragma('busy_timeout = 5000');
	const db = drizzle(sqlite, { schema });
	migrate(db, { migrationsFolder: migrationsDir });
	return db;
}

let shared: Db | null = null;

/** The database of this process, at DATABASE_PATH. The first call opens and migrates it. */
export function getDb(): Db {
	shared ??= openDb(getBaseEnv().databasePath);
	return shared;
}
