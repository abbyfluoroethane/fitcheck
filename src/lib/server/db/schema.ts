// The database schema. Change this file, then run `npm run db:generate` to make a migration.
// All datetimes are ISO 8601 UTC text (new Date().toISOString()). Dates are YYYY-MM-DD text.

import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';
import { CATEGORIES, STATUSES } from '../../shared/types';
import { SIZE_SYSTEMS, SIZE_WIDTHS } from '../../shared/sizes';
import { UNITS } from '../../shared/units';
import { FIT_SOURCES, FIT_STATUSES } from '../../shared/fit-status';
import { LENGTH_UNITS, MEASUREMENTS } from '../../shared/profile';
import { WEAR_STATES } from '../../shared/wear';

/**
 * One row per person who signed in. The id is the Pocket ID user id (`sub`), "dev" with
 * DEV_AUTH_BYPASS=1. Every item belongs to one user. A user sees only their own items.
 */
export const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email'),
	createdAt: text('created_at').notNull(),
	lastSeenAt: text('last_seen_at').notNull()
});

export type UserRow = typeof user.$inferSelect;

/**
 * A place where clothes are: a closet, a dresser, a storage bin, another home. Each user has
 * their own list. Only locations.ts writes this table. See src/lib/shared/locations.ts.
 */
export const location = sqliteTable(
	'location',
	{
		/** ULID. */
		id: text('id').primaryKey(),
		/** The user (user.id). Not a foreign key, the same as item.owner_id. */
		ownerId: text('owner_id').notNull(),
		/** Unique per owner among the locations that are not archived, ignoring case. */
		name: text('name').notNull(),
		/** Display order. The user can change it. */
		sortOrder: integer('sort_order').notNull().default(0),
		/** True on exactly one location per owner: new items go there. */
		isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
		createdAt: text('created_at').notNull(),
		/** Null, or when it was archived. An archived location is empty. It is never deleted. */
		archivedAt: text('archived_at')
	},
	(table) => [
		index('location_owner_idx').on(table.ownerId),
		// At most one default per owner. The location service keeps it at exactly one.
		uniqueIndex('location_one_default_idx')
			.on(table.ownerId)
			.where(sql`${table.isDefault} = 1`)
	]
);

export type LocationRow = typeof location.$inferSelect;

export const item = sqliteTable(
	'item',
	{
		/** ULID. */
		id: text('id').primaryKey(),
		/**
		 * The user who owns the item (user.id). Not a foreign key: an item can exist before its
		 * owner signs in for the first time (see adoptUnowned in items.ts). '' means no owner yet.
		 */
		ownerId: text('owner_id').notNull().default(''),
		/**
		 * The variant group. Items with the same group id are variants of one base item: the same
		 * name, brand, model, category and section, with their own color, size, photos and status.
		 * An item that is alone has its own id here. The item service keeps the shared fields equal
		 * in a group.
		 */
		groupId: text('group_id').notNull().default(''),
		category: text('category', { enum: CATEGORIES }).notNull(),
		section: text('section').notNull(),
		name: text('name').notNull(),
		brand: text('brand'),
		/** The model or product line, for example "724" or "Polley". */
		model: text('model'),
		color: text('color').notNull().default(''),
		colorSecondary: text('color_secondary'),
		/** A key of SIZE_SYSTEMS (src/lib/shared/sizes.ts). Null: no size. */
		sizeSystem: text('size_system', { enum: SIZE_SYSTEMS }),
		/** The size in the spelling of its system's list. Free text for the system "other". */
		size: text('size'),
		/** Shoes only: a key of SIZE_WIDTHS. Null: a regular width. */
		sizeWidth: text('size_width', { enum: SIZE_WIDTHS }),
		/**
		 * Style fields (src/lib/shared/styles.ts). A list field holds a key of its list. A number
		 * field holds inches. Fit and fit notes are per variant. The others are shared by the group.
		 */
		fit: text('fit'),
		fitNotes: text('fit_notes'),
		cut: text('cut'),
		rise: text('rise'),
		length: text('length'),
		inseam: real('inseam'),
		silhouette: text('silhouette'),
		neckline: text('neckline'),
		sleeve: text('sleeve'),
		heel: text('heel'),
		heelShape: text('heel_shape'),
		heelHeight: real('heel_height'),
		platformHeight: real('platform_height'),
		/**
		 * How the variant fits the user now (src/lib/shared/fit-status.ts). Null: unknown. Per
		 * variant. Not the `fit` style field, which is the cut of the garment.
		 */
		fitStatus: text('fit_status', { enum: FIT_STATUSES }),
		/**
		 * inferred: from the size and the user's current size, kept up to date by the item service.
		 * manual: set by the user, never changed by inference. Null when fit_status is null.
		 */
		fitStatusSource: text('fit_status_source', { enum: FIT_SOURCES }),
		/** 1 or more. */
		quantity: integer('quantity').notNull().default(1),
		/** A key of UNITS (src/lib/shared/units.ts). */
		unit: text('unit', { enum: UNITS }).notNull().default('each'),
		status: text('status', { enum: STATUSES }).notNull().default('ok'),
		/**
		 * Where the variant is (location.id). Per variant. Null only before the one-time backfill
		 * (backfillLocations in db/index.ts) and on items with no owner yet. The item service
		 * always sets it.
		 */
		locationId: text('location_id').references(() => location.id),
		/** clean, worn or dirty (src/lib/shared/wear.ts). Per variant. */
		wear: text('wear', { enum: WEAR_STATES }).notNull().default('clean'),
		/** Date as YYYY-MM-DD: the day it was last marked worn or dirty. Null: never. */
		lastWornAt: text('last_worn_at'),
		notes: text('notes').notNull().default(''),
		acquiredOn: text('acquired_on'),
		archivedAt: text('archived_at'),
		createdAt: text('created_at').notNull(),
		updatedAt: text('updated_at').notNull()
	},
	(table) => [
		index('item_owner_category_section_idx').on(table.ownerId, table.category, table.section),
		index('item_status_idx').on(table.status),
		index('item_group_idx').on(table.groupId),
		index('item_owner_fit_status_idx').on(table.ownerId, table.fitStatus),
		index('item_owner_location_idx').on(table.ownerId, table.locationId),
		check(
			'item_category_check',
			sql`${table.category} in ('tops', 'bottoms', 'dresses_skirts', 'outerwear', 'shoes', 'underwear', 'sleep_lounge', 'accessories')`
		),
		check('item_status_check', sql`${table.status} in ('love', 'ok', 'rarely', 'donate')`),
		check('item_wear_check', sql`${table.wear} in ('clean', 'worn', 'dirty')`)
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
		/**
		 * The original with its background removed (PNG), or null. When it is set, the thumb and
		 * mcp copies are made from it. The original stays, so the cutout can be undone.
		 */
		cutoutPath: text('cutout_path'),
		/**
		 * The STUDIO_VERSION (photos/studio.ts) that made the copies. 0: made before the studio
		 * step. A photo with an older version is made again in the background.
		 */
		studioVersion: integer('studio_version').notNull().default(0),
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

export const tag = sqliteTable(
	'tag',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		/** The user who owns the tag (user.id). Each user has their own tags. */
		ownerId: text('owner_id').notNull().default(''),
		/** Lowercase, trimmed. */
		name: text('name').notNull()
	},
	(table) => [uniqueIndex('tag_owner_name_idx').on(table.ownerId, table.name)]
);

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

/**
 * The profile of a user: one row per user, made at the first write. Only profile.ts writes the
 * profile tables. A user who never wrote one has the defaults of EMPTY_PROFILE.
 */
export const profile = sqliteTable('profile', {
	/** The user (user.id). Not a foreign key, the same as item.owner_id. */
	ownerId: text('owner_id').primaryKey(),
	/** The unit to show lengths in. Lengths are stored in cm. */
	lengthUnit: text('length_unit', { enum: LENGTH_UNITS }).notNull().default('in'),
	/** The location where the user is now (location.id). Null: everywhere. */
	currentLocationId: text('current_location_id'),
	updatedAt: text('updated_at').notNull()
});

/** One body measurement on one day. The rows of a user make the history. */
export const measurement = sqliteTable(
	'measurement',
	{
		/** ULID. */
		id: text('id').primaryKey(),
		ownerId: text('owner_id').notNull(),
		kind: text('kind', { enum: MEASUREMENTS }).notNull(),
		/** The length in cm, rounded to a tenth. */
		valueCm: real('value_cm').notNull(),
		/** Date as YYYY-MM-DD. */
		measuredOn: text('measured_on').notNull(),
		createdAt: text('created_at').notNull()
	},
	(table) => [index('measurement_owner_kind_idx').on(table.ownerId, table.kind)]
);

/**
 * The size that fits a user now in one size system. A guideline: it sets the inferred fit status
 * of the variants in that system (src/lib/shared/fit-status.ts).
 */
export const currentSize = sqliteTable(
	'current_size',
	{
		ownerId: text('owner_id').notNull(),
		sizeSystem: text('size_system', { enum: SIZE_SYSTEMS }).notNull(),
		/** In the spelling of the system's list (normalizeSize). */
		size: text('size').notNull(),
		updatedAt: text('updated_at').notNull()
	},
	(table) => [primaryKey({ columns: [table.ownerId, table.sizeSystem] })]
);

export type ProfileRow = typeof profile.$inferSelect;
export type MeasurementRow = typeof measurement.$inferSelect;
export type CurrentSizeRow = typeof currentSize.$inferSelect;
