// The database schema. Change this file, then run `npm run db:generate` to make a migration.
// All datetimes are ISO 8601 UTC text (new Date().toISOString()). Dates are YYYY-MM-DD text.

import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';
import { CATEGORIES, STATUSES } from '../../shared/types';
import { UNITS } from '../../shared/units';

export const item = sqliteTable(
	'item',
	{
		/** ULID. */
		id: text('id').primaryKey(),
		category: text('category', { enum: CATEGORIES }).notNull(),
		section: text('section').notNull(),
		name: text('name').notNull(),
		brand: text('brand'),
		color: text('color').notNull().default(''),
		colorSecondary: text('color_secondary'),
		size: text('size'),
		fit: text('fit'),
		/** 1 or more. */
		quantity: integer('quantity').notNull().default(1),
		/** A key of UNITS (src/lib/shared/units.ts). */
		unit: text('unit', { enum: UNITS }).notNull().default('each'),
		status: text('status', { enum: STATUSES }).notNull().default('ok'),
		notes: text('notes').notNull().default(''),
		acquiredOn: text('acquired_on'),
		archivedAt: text('archived_at'),
		createdAt: text('created_at').notNull(),
		updatedAt: text('updated_at').notNull()
	},
	(table) => [
		index('item_category_section_idx').on(table.category, table.section),
		index('item_status_idx').on(table.status),
		check(
			'item_category_check',
			sql`${table.category} in ('tops', 'bottoms', 'dresses_skirts', 'outerwear', 'shoes', 'underwear', 'sleep_lounge', 'accessories')`
		),
		check('item_status_check', sql`${table.status} in ('love', 'ok', 'rarely', 'donate')`)
	]
);

export const photo = sqliteTable(
	'photo',
	{
		/** ULID. */
		id: text('id').primaryKey(),
		itemId: text('item_id')
			.notNull()
			.references(() => item.id, { onDelete: 'cascade' }),
		/** File paths are relative to PHOTOS_DIR. */
		originalPath: text('original_path').notNull(),
		thumbPath: text('thumb_path').notNull(),
		mcpPath: text('mcp_path').notNull(),
		isPrimary: integer('is_primary', { mode: 'boolean' }).notNull().default(false),
		createdAt: text('created_at').notNull()
	},
	(table) => [
		index('photo_item_idx').on(table.itemId),
		// At most one primary photo per item. The photo service keeps it at exactly one.
		uniqueIndex('photo_one_primary_idx')
			.on(table.itemId)
			.where(sql`${table.isPrimary} = 1`)
	]
);

export const tag = sqliteTable('tag', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** Lowercase, trimmed. */
	name: text('name').notNull().unique()
});

export const itemTag = sqliteTable(
	'item_tag',
	{
		itemId: text('item_id')
			.notNull()
			.references(() => item.id, { onDelete: 'cascade' }),
		tagId: integer('tag_id')
			.notNull()
			.references(() => tag.id, { onDelete: 'cascade' })
	},
	(table) => [
		primaryKey({ columns: [table.itemId, table.tagId] }),
		index('item_tag_tag_idx').on(table.tagId)
	]
);

export type ItemRow = typeof item.$inferSelect;
export type ItemInsert = typeof item.$inferInsert;
export type PhotoRow = typeof photo.$inferSelect;
export type PhotoInsert = typeof photo.$inferInsert;
export type TagRow = typeof tag.$inferSelect;

/**
 * Settings that the setup wizard stores: the env var names of SETTING_KEYS in env.ts, and the
 * setup state (setup_completed_at, setup_token_hash). Only settings.ts uses this table.
 */
export const setting = sqliteTable('setting', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedAt: text('updated_at').notNull()
});

export type SettingRow = typeof setting.$inferSelect;

/**
 * One row per MCP client that the owner connected through OAuth (src/lib/server/oauth.ts).
 * A refresh replaces the token hash, so the row lasts as long as the connection. Revoking the
 * row ends the connection. The raw token is never stored.
 */
export const mcpGrant = sqliteTable(
	'mcp_grant',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		/** The client_name that the client gave at registration. */
		clientName: text('client_name').notNull(),
		/** The redirect URI of the approval. It names where the client runs. */
		redirectUri: text('redirect_uri').notNull(),
		/** The Pocket ID user (`sub`) who approved the connection. */
		subject: text('subject').notNull(),
		/** SHA-256 of the current access token, hex. */
		tokenHash: text('token_hash').notNull(),
		expiresAt: text('expires_at').notNull(),
		createdAt: text('created_at').notNull(),
		lastUsedAt: text('last_used_at'),
		revokedAt: text('revoked_at')
	},
	(table) => [uniqueIndex('mcp_grant_token_hash_idx').on(table.tokenHash)]
);

export type McpGrantRow = typeof mcpGrant.$inferSelect;
