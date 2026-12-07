// Test helper. Import it from *.test.ts files only.

import path from 'node:path';
import { openDb, type Db } from '../db';

/** A new, empty, migrated database in memory. Each call gives a separate database. */
export function createTestDb(): Db {
	return openDb(':memory:', path.resolve('drizzle'));
}
