// The user table: one row per person who signed in to the web UI. Login (auth.ts) writes it.
// Items and tags point at users by id (item.owner_id). The row holds the name and email to show.

import { eq } from 'drizzle-orm';
import type { Db } from './db';
import { user, type UserRow } from './db/schema';

export interface UserInfo {
	id: string;
	name: string;
	email: string | null;
}

/** Adds the user, or updates the name, email and last seen time of a known user. */
export function recordUser(db: Db, info: UserInfo, now: Date = new Date()): UserRow {
	const stamp = now.toISOString();
	db.insert(user)
		.values({
			id: info.id,
			name: info.name,
			email: info.email,
			createdAt: stamp,
			lastSeenAt: stamp
		})
		.onConflictDoUpdate({
			target: user.id,
			set: { name: info.name, email: info.email, lastSeenAt: stamp }
		})
		.run();
	const row = db.select().from(user).where(eq(user.id, info.id)).get();
	if (!row) throw new Error(`The user ${info.id} was not saved.`);
	return row;
}

/** All users who signed in, oldest first. */
export function listUsers(db: Db): UserRow[] {
	return db.select().from(user).orderBy(user.createdAt).all();
}
