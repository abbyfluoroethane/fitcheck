// The settings that the setup wizard stores in the `setting` table. better-sqlite3 is
// synchronous, so getEnv() can read them with no await.
//
// Keys: the env var names in SETTING_KEYS (env.ts), and the setup state below. Only this file
// uses the `setting` table.

import { inArray } from 'drizzle-orm';
import { getDb, schema, type Db } from './db';
import { invalidateEnv, useStoredSettings } from './env';

/** ISO datetime of the end of the setup. Setup is complete when this key exists. */
export const SETUP_COMPLETED_AT = 'setup_completed_at';
/** SHA-256 hash (hex) of the setup token. Deleted when setup is complete. */
export const SETUP_TOKEN_HASH = 'setup_token_hash';

export interface SettingsStore {
	/** All stored settings, by key. */
	all(): Record<string, string>;
	/** One setting, or null. */
	get(key: string): string | null;
	/** Writes each value. A null value deletes the key. All changes go in one transaction. */
	set(changes: Record<string, string | null>): void;
}

/** A settings store on `db`. It keeps the values in memory and reads them again after `set`. */
export function createSettingsStore(db: Db, clock: () => Date = () => new Date()): SettingsStore {
	let cache: Record<string, string> | null = null;
	const all = () => {
		cache ??= Object.fromEntries(
			db
				.select()
				.from(schema.setting)
				.all()
				.map((row) => [row.key, row.value])
		);
		return cache;
	};
	return {
		all: () => ({ ...all() }),
		get: (key) => all()[key] ?? null,
		set(changes) {
			const now = clock().toISOString();
			const removed = Object.keys(changes).filter((key) => changes[key] === null);
			db.transaction((tx) => {
				if (removed.length > 0) {
					tx.delete(schema.setting).where(inArray(schema.setting.key, removed)).run();
				}
				for (const [key, value] of Object.entries(changes)) {
					if (value === null) continue;
					tx.insert(schema.setting)
						.values({ key, value, updatedAt: now })
						.onConflictDoUpdate({ target: schema.setting.key, set: { value, updatedAt: now } })
						.run();
				}
			});
			cache = null;
		}
	};
}

let shared: SettingsStore | null = null;

/**
 * The settings store of this process, on the database at DATABASE_PATH. The first call also
 * connects it to getEnv(), and each `set` makes getEnv() read the settings again.
 */
export function getSettings(): SettingsStore {
	if (!shared) {
		const store = createSettingsStore(getDb());
		shared = {
			all: () => store.all(),
			get: (key) => store.get(key),
			set(changes) {
				store.set(changes);
				invalidateEnv();
			}
		};
		useStoredSettings(() => store.all());
	}
	return shared;
}
