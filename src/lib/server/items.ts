// The item service. The web UI and the MCP tools call ONLY this service to read and write
// items. They do not use the database directly.
//
// A service belongs to one user (its owner id). Every read and write sees only the items and
// tags of that user. An id of another user's item acts as an unknown id.
//
// Variant groups: items with the same groupId share GROUP_FIELDS. The service keeps those fields
// equal in a group: update, addVariant and joinGroup write them to every item in the group.
//
// Fit status: a variant without a manual fit status gets one from its size and the owner's
// current size in the same system (src/lib/shared/fit-status.ts). The service sets it on each
// write. When a current size changes, the profile service calls reinferFitStatus.
//
// Locations and wear: each variant is in one location of its owner (locationId) and has a wear
// state. A write that names no location puts a new item in the default location
// (ensureDefaultLocation in locations.ts), and a new variant in the location of its base. Marking
// an item dirty sets lastWornAt to today. Clean keeps the date. The location service
// moves items only through moveAllItems here, so this file stays the one writer of item.
//
// Work package A implements createItemService. The interface is frozen: a change to it needs a
// note in the builder's report.

import { defaultUnit } from '../shared/units';
import { and, asc, eq, inArray, isNull, notInArray, sql, type SQL } from 'drizzle-orm';
import { monotonicFactory } from 'ulid';
import { DEFAULT_SECTIONS, canonicalSection, isDefaultSection } from '../shared/sections';
import {
	CATEGORIES,
	CATEGORY_LABELS,
	GROUP_FIELDS,
	itemCreateSchema,
	itemFiltersSchema,
	itemUpdateSchema,
	variantCreateSchema,
	type CategorySections,
	type ItemGroup,
	type VariantCreate,
	type Item,
	type ItemCreate,
	type ItemDetail,
	type ItemFilters,
	type ItemFiltersParsed,
	type ItemUpdate,
	type BulkUpdate,
	bulkUpdateSchema,
	MAX_BULK_IDS,
	type Photo,
	type TagCount,
	type FieldValues
} from '../shared/types';
import { schema, type Db } from './db';
import { activeLocationOrThrow, ensureDefaultLocation, loadLocation } from './locations';
import { setsLastWorn, type Wear } from '../shared/wear';
import { NotFoundError, ValidationError } from './errors';
import { parseOrThrow, sizeOrThrow, stylesOrThrow } from './validate';
import { compareSizes, sizeFilterValues, type SizeSystem } from '../shared/sizes';
import { resolveFitStatus, type CurrentSizes } from '../shared/fit-status';
import {
	findOption,
	LIST_FIELDS,
	SHARED_STYLE_FIELDS,
	STYLE_FIELDS,
	STYLE_FIELD_LABELS,
	validValuesText,
	type StyleField
} from '../shared/styles';

export interface ItemService {
	/**
	 * Finds items. See itemFiltersSchema in src/lib/shared/types.ts for the filter rules.
	 * Order: category (in the CATEGORIES order), then section A to Z, then name A to Z,
	 * all ignoring case. Then id.
	 * Throws ValidationError when the filters are not valid.
	 */
	search(filters?: ItemFilters): Promise<Item[]>;

	/**
	 * Counts the items that match the filters. Ignores `limit` and `offset`.
	 * Throws ValidationError when the filters are not valid.
	 */
	count(filters?: ItemFilters): Promise<number>;

	/** Gets one item with its photos. Archived items also show. Null when the id is unknown. */
	get(id: string): Promise<ItemDetail | null>;

	/**
	 * Gets the items with the given ids, in the order of `ids`. Archived items also show.
	 * The result skips unknown ids and has each item one time.
	 */
	getMany(ids: readonly string[]): Promise<Item[]>;

	/**
	 * Makes an item. Sets id (ULID), createdAt and updatedAt. Stores the section in its default
	 * spelling when one matches (canonicalSection). Puts the item in `locationId`, else in the
	 * default location (made when the owner has none). Wear starts clean unless given.
	 * Throws ValidationError when the input is not valid, or the location is not the owner's or
	 * is archived.
	 */
	create(input: ItemCreate): Promise<ItemDetail>;

	/**
	 * Changes the given fields of an item and sets updatedAt. A field that is absent does not
	 * change. `tags`, when present, replaces the full tag list. `locationId` moves only this
	 * variant. `wear` dirty sets lastWornAt to today, clean keeps it.
	 * Throws NotFoundError when the id is unknown. Throws ValidationError when the input is not
	 * valid, or the location is not the owner's or is archived.
	 */
	update(id: string, patch: ItemUpdate): Promise<ItemDetail>;

	/**
	 * Archives an item: sets archivedAt and updatedAt to now. When the item is archived already,
	 * the call changes nothing and returns the item.
	 * Throws NotFoundError when the id is unknown.
	 */
	archive(id: string): Promise<ItemDetail>;

	/**
	 * Undoes archive: sets archivedAt to null and updatedAt to now. When the item is not
	 * archived, the call changes nothing and returns the item.
	 * Throws NotFoundError when the id is unknown.
	 */
	unarchive(id: string): Promise<ItemDetail>;

	/**
	 * Lists all eight categories in the CATEGORIES order, each with its sections and counts.
	 * Every default section shows, also with a count of 0. Archived items do not count.
	 */
	listSections(): Promise<CategorySections[]>;

	/**
	 * Lists the tags that at least one item uses (archived items do not count), A to Z.
	 */
	listTags(): Promise<TagCount[]>;

	/**
	 * Lists the different values of color and colorSecondary of the items that are not
	 * archived, A to Z. Values that differ only in case show one time. No empty string.
	 * For filter menus and form hints.
	 */
	listColors(): Promise<string[]>;

	/**
	 * Lists the different brands of the items that are not archived, A to Z.
	 * Values that differ only in case show one time. For the combobox hints of the forms.
	 */
	listFieldValues(): Promise<FieldValues>;

	/**
	 * Finds variant groups. The filters pick the variants. A group shows when at least one of its
	 * variants matches, with only the variants that match. `limit` and `offset` count groups.
	 * Order: as search, by the first matching variant of each group.
	 * Throws ValidationError when the filters are not valid.
	 */
	searchGroups(filters?: ItemFilters): Promise<ItemGroup[]>;

	/** Counts the groups that searchGroups finds. Ignores `limit` and `offset`. */
	countGroups(filters?: ItemFilters): Promise<number>;

	/**
	 * Makes a new variant in the group of `baseId`. The group fields come from the base item. The
	 * location comes from `locationId`, else from the base item, not the default.
	 * Throws NotFoundError when `baseId` is unknown. Throws ValidationError when the input is
	 * not valid.
	 */
	addVariant(baseId: string, input: VariantCreate): Promise<ItemDetail>;

	/**
	 * Moves item `id` into the group of item `targetId`. Item `id` takes the group fields of the
	 * target. Its own fields (color, size, photos, tags and the rest) stay. When `id` was the
	 * only item in its old group, that group ends. Nothing changes when both are in one group.
	 * Throws NotFoundError when an id is unknown.
	 */
	joinGroup(id: string, targetId: string): Promise<ItemDetail>;

	/**
	 * Takes an item out of its group. It keeps its fields and becomes a base item of its own.
	 * Nothing changes when the item is alone. Throws NotFoundError when the id is unknown.
	 */
	leaveGroup(id: string): Promise<ItemDetail>;

	/**
	 * Sets the location, the wear state or both on many items at once, in one transaction. Each id
	 * must be an item of the owner (archived ones too), or nothing changes. Dirty sets
	 * lastWornAt to today. Gives the count of items, each id one time. An empty list gives 0.
	 * Throws NotFoundError for the first unknown id. Throws ValidationError when the patch names
	 * no field, or a location that is unknown or archived.
	 */
	bulkUpdate(ids: readonly string[], patch: BulkUpdate): Promise<number>;

	/**
	 * Laundry done: marks every dirty item of the owner clean, or with `locationId` only the dirty
	 * items of that location. Archived items stay as they are. The last worn date stays.
	 * Gives the count of items that changed. Throws NotFoundError when the location is unknown.
	 */
	markClean(locationId?: string): Promise<number>;
}

/**
 * Gives the items that have no owner yet ('') to `ownerId`, with their tags. The 0005 migration
 * leaves the owner empty when OIDC_ALLOWED_SUBS comes from an env var. Returns the count of items
 * that changed.
 */
export function adoptUnowned(db: Db, ownerId: string): number {
	if (!ownerId) return 0;
	return db.transaction((tx) => {
		const moved = tx
			.update(schema.item)
			.set({ ownerId })
			.where(eq(schema.item.ownerId, ''))
			.run().changes;
		// Items with no owner have no location yet (backfillLocations skips them).
		if (moved > 0) placeHomeless(tx, ownerId);
		const unownedTags = tx.select().from(schema.tag).where(eq(schema.tag.ownerId, '')).all();
		for (const row of unownedTags) {
			const same = tx
				.select({ id: schema.tag.id })
				.from(schema.tag)
				.where(and(eq(schema.tag.ownerId, ownerId), eq(schema.tag.name, row.name)))
				.get();
			if (same) {
				// The owner has this tag already: point the links at it and drop the copy.
				tx.update(schema.itemTag)
					.set({ tagId: same.id })
					.where(eq(schema.itemTag.tagId, row.id))
					.run();
				tx.delete(schema.tag).where(eq(schema.tag.id, row.id)).run();
			} else {
				tx.update(schema.tag).set({ ownerId }).where(eq(schema.tag.id, row.id)).run();
			}
		}
		return moved;
	});
}

/**
 * Puts the items of the owner that have no location in the owner's default location. Gives the
 * count. adoptUnowned calls it. Reads also treat a missing location as the default (hydrate).
 */
export function placeHomeless(conn: Conn, ownerId: string): number {
	const homeless = conn
		.select({ id: item.id })
		.from(item)
		.where(and(eq(item.ownerId, ownerId), isNull(item.locationId)))
		.get();
	if (!homeless) return 0;
	const home = ensureDefaultLocation(conn, ownerId);
	return conn
		.update(item)
		.set({ locationId: home.id })
		.where(and(eq(item.ownerId, ownerId), isNull(item.locationId)))
		.run().changes;
}

/**
 * Moves every item of the owner in location `fromId`, archived items too, to `toId`, and sets
 * their updatedAt. Gives the count. The location service calls it in the transaction that
 * archives `fromId`. It does not check the locations: the caller does.
 */
export function moveAllItems(conn: Conn, ownerId: string, fromId: string, toId: string): number {
	return conn
		.update(item)
		.set({ locationId: toId, updatedAt: new Date().toISOString() })
		.where(and(eq(item.ownerId, ownerId), eq(item.locationId, fromId)))
		.run().changes;
}

/** The count of items of the owner in each location id. Archived items do not count. */
export function countItemsByLocation(conn: Conn, ownerId: string): Map<string, number> {
	const rows = conn
		.select({ locationId: item.locationId, count: sql<number>`count(*)` })
		.from(item)
		.where(and(eq(item.ownerId, ownerId), isNull(item.archivedAt)))
		.groupBy(item.locationId)
		.all();
	const out = new Map<string, number>();
	for (const row of rows) if (row.locationId) out.set(row.locationId, row.count);
	return out;
}

/** Today as YYYY-MM-DD, in UTC. */
// The local date (YYYY-MM-DD), in the time zone of the server (TZ) or the browser.
const today = () => new Date().toLocaleDateString('en-CA');

/** The wear fields to store when a write sets `wear`. Clean keeps the last worn date. */
function wearChanges(wear: Wear | undefined): { wear?: Wear; lastWornAt?: string } {
	if (wear === undefined) return {};
	return setsLastWorn(wear) ? { wear, lastWornAt: today() } : { wear };
}

/** The different values, A to Z. Values that differ only in case show one time, the first in sort. */
export function distinctValues(values: Iterable<string | null>): string[] {
	const seen = new Map<string, string>();
	for (const value of values) {
		const text = (value ?? '').trim();
		if (text === '') continue;
		const key = text.toLowerCase();
		const old = seen.get(key);
		if (old === undefined || text < old) seen.set(key, text);
	}
	return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
}

const { item, itemTag, photo, tag, currentSize } = schema;

/** SQLite allows a limited count of variables in one query. Lists are split in chunks. */
const CHUNK = 500;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Conn = Db | Tx;

function chunks<T>(list: readonly T[], size = CHUNK): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
	return out;
}

/** Makes a LIKE pattern that matches `text` anywhere. Escapes % _ and \. */
function likePattern(text: string): string {
	return `%${text.toLowerCase().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const like = (column: unknown, pattern: string): SQL =>
	sql`lower(${column}) like ${pattern} escape '\\'`;

const categoryRank = sql`case ${item.category} ${sql.join(
	CATEGORIES.map((category, index) => sql`when ${category} then ${index}`),
	sql` `
)} end`;

function filterConditions(ownerId: string, filters: ItemFiltersParsed): SQL[] {
	const conditions: SQL[] = [eq(item.ownerId, ownerId)];
	if (!filters.includeArchived) conditions.push(isNull(item.archivedAt));
	if (filters.category) conditions.push(eq(item.category, filters.category));
	if (filters.status) conditions.push(eq(item.status, filters.status));
	if (filters.section) {
		conditions.push(sql`lower(${item.section}) = ${filters.section.toLowerCase()}`);
	}
	if (filters.color) {
		const pattern = likePattern(filters.color);
		conditions.push(
			sql`(${like(item.color, pattern)} or ${like(sql`coalesce(${item.colorSecondary}, '')`, pattern)})`
		);
	}
	if (filters.sizeSystem) conditions.push(eq(item.sizeSystem, filters.sizeSystem));
	if (filters.size) {
		const values = filters.sizeSystem
			? sizeFilterValues(filters.size, filters.sizeSystem)
			: sizeFilterValues(filters.size);
		conditions.push(
			sql`lower(coalesce(${item.size}, '')) in (${sql.join(
				values.map((value) => sql`${value}`),
				sql`, `
			)})`
		);
	}
	if (filters.tag) {
		conditions.push(
			sql`exists (select 1 from ${itemTag} join ${tag} on ${tag.id} = ${itemTag.tagId} where ${itemTag.itemId} = ${item.id} and ${tag.name} = ${filters.tag})`
		);
	}
	for (const field of LIST_FIELDS) {
		const wanted = filters[field];
		if (!wanted || wanted.length === 0) continue;
		const keys = wanted.map((raw) => {
			const option = findOption(field, raw);
			if (!option) {
				throw new ValidationError([
					{
						path: field,
						message: `${STYLE_FIELD_LABELS[field]}: choose one of ${validValuesText(field)}`
					}
				]);
			}
			return option.value;
		});
		conditions.push(inArray(item[field], keys));
	}
	if (filters.locationId) {
		conditions.push(
			filters.locationId.length > 0 ? inArray(item.locationId, filters.locationId) : sql`0`
		);
	}
	if (filters.wear) {
		conditions.push(filters.wear.length > 0 ? inArray(item.wear, filters.wear) : sql`0`);
	}
	if (filters.fitStatus) {
		const { statuses, unknown } = filters.fitStatus;
		const parts: SQL[] = [];
		if (statuses.length > 0) parts.push(inArray(item.fitStatus, statuses));
		if (unknown) parts.push(isNull(item.fitStatus));
		conditions.push(parts.length > 0 ? sql`(${sql.join(parts, sql` or `)})` : sql`0`);
	}
	if (filters.text) {
		const pattern = likePattern(filters.text);
		const parts = [
			item.name,
			item.section,
			item.color,
			item.notes,
			sql`coalesce(${item.brand}, '')`,
			sql`coalesce(${item.model}, '')`,
			sql`coalesce(${item.colorSecondary}, '')`,
			sql`coalesce(${item.size}, '')`,
			sql`coalesce(${item.fitNotes}, '')`
		].map((column) => like(column, pattern));
		parts.push(
			sql`exists (select 1 from ${itemTag} join ${tag} on ${tag.id} = ${itemTag.tagId} where ${itemTag.itemId} = ${item.id} and ${like(tag.name, pattern)})`
		);
		conditions.push(sql`(${sql.join(parts, sql` or `)})`);
	}
	return conditions;
}

type ItemRow = typeof item.$inferSelect;

/** The current size of each system of a user, from the current_size table. */
export function loadCurrentSizes(conn: Conn, ownerId: string): CurrentSizes {
	const rows = conn
		.select({ sizeSystem: currentSize.sizeSystem, size: currentSize.size })
		.from(currentSize)
		.where(eq(currentSize.ownerId, ownerId))
		.all();
	return Object.fromEntries(rows.map((row) => [row.sizeSystem, row.size]));
}

/**
 * Sets the inferred fit status again on every variant of a user without a manual one, in the
 * given size systems (all when absent). Archived items too. It does not change updatedAt: the
 * item did not change, the user's size did. Gives the count of variants whose status changed.
 * The profile service calls it in the transaction that changes a current size.
 */
export function reinferFitStatus(conn: Conn, ownerId: string, systems?: SizeSystem[]): number {
	if (systems && systems.length === 0) return 0;
	const current = loadCurrentSizes(conn, ownerId);
	const conditions: SQL[] = [
		eq(item.ownerId, ownerId),
		sql`coalesce(${item.fitStatusSource}, '') <> 'manual'`
	];
	if (systems) conditions.push(inArray(item.sizeSystem, systems));
	const rows = conn
		.select({
			id: item.id,
			sizeSystem: item.sizeSystem,
			size: item.size,
			sizeWidth: item.sizeWidth,
			fitStatus: item.fitStatus,
			fitStatusSource: item.fitStatusSource
		})
		.from(item)
		.where(and(...conditions))
		.all();
	let changed = 0;
	for (const row of rows) {
		const next = resolveFitStatus(undefined, row, current, row);
		if (next.fitStatus === row.fitStatus && next.fitStatusSource === row.fitStatusSource) continue;
		conn.update(item).set(next).where(eq(item.id, row.id)).run();
		changed += 1;
	}
	return changed;
}

function toPhoto(row: typeof photo.$inferSelect): Photo {
	return {
		id: row.id,
		itemId: row.itemId,
		isPrimary: row.isPrimary,
		hasCutout: row.cutoutPath !== null,
		createdAt: row.createdAt
	};
}

/** Photos in the order of ItemDetail: primary first, then oldest first, then id. */
function comparePhotos(a: Photo, b: Photo): number {
	return (
		Number(b.isPrimary) - Number(a.isPrimary) ||
		a.createdAt.localeCompare(b.createdAt) ||
		a.id.localeCompare(b.id)
	);
}

/**
 * Loads tags and photos of the given rows in a fixed number of queries per chunk. A row with no
 * location (from before the backfill) shows in the default location of its owner.
 */
function hydrate(conn: Conn, rows: ItemRow[]): ItemDetail[] {
	const homes = new Map<string, string>();
	const locationOf = (row: ItemRow): string => {
		if (row.locationId) return row.locationId;
		let home = homes.get(row.ownerId);
		if (!home) {
			home = ensureDefaultLocation(conn, row.ownerId).id;
			homes.set(row.ownerId, home);
		}
		return home;
	};
	const tagsByItem = new Map<string, string[]>();
	const photosByItem = new Map<string, Photo[]>();
	for (const part of chunks(rows.map((row) => row.id))) {
		const tagRows = conn
			.select({ itemId: itemTag.itemId, name: tag.name })
			.from(itemTag)
			.innerJoin(tag, eq(tag.id, itemTag.tagId))
			.where(inArray(itemTag.itemId, part))
			.all();
		for (const row of tagRows) {
			const list = tagsByItem.get(row.itemId) ?? [];
			list.push(row.name);
			tagsByItem.set(row.itemId, list);
		}
		const photoRows = conn.select().from(photo).where(inArray(photo.itemId, part)).all();
		for (const row of photoRows) {
			const list = photosByItem.get(row.itemId) ?? [];
			list.push(toPhoto(row));
			photosByItem.set(row.itemId, list);
		}
	}
	return rows.map((row) => {
		const photos = (photosByItem.get(row.id) ?? []).sort(comparePhotos);
		return {
			...row,
			locationId: locationOf(row),
			tags: (tagsByItem.get(row.id) ?? []).sort((a, b) => a.localeCompare(b)),
			primaryPhotoId: photos.find((entry) => entry.isPrimary)?.id ?? null,
			photos,
			variants: []
		};
	});
}

/** Drops the photos. For lists, which do not carry them. */
function toItem(detail: ItemDetail): Item {
	const { photos, variants, ...rest } = detail;
	void photos;
	void variants;
	return rest;
}

/** Variants in group order: main color A to Z, then size small to large, then id. */
export function compareVariants(a: Item, b: Item): number {
	return a.color.localeCompare(b.color) || compareSizes(a, b) || a.id.localeCompare(b.id);
}

/** The group fields of a row, for a write to the other items of its group. */
function groupFieldsOf(row: Pick<ItemRow, (typeof GROUP_FIELDS)[number]>) {
	return {
		category: row.category,
		section: row.section,
		name: row.name,
		brand: row.brand,
		model: row.model
	};
}

/** The shared style fields of a row, for a write to the other items of its group. */
function sharedStylesOf(row: ItemRow) {
	return Object.fromEntries(SHARED_STYLE_FIELDS.map((field) => [field, row[field]])) as Pick<
		ItemRow,
		(typeof SHARED_STYLE_FIELDS)[number]
	>;
}

/** The style fields of an input, and the rest of it. */
export function splitStyles<T extends Record<string, unknown>>(input: T) {
	const styles: Partial<Record<StyleField | 'fitNotes', unknown>> = {};
	const rest: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(input)) {
		if ((STYLE_FIELDS as readonly string[]).includes(key) || key === 'fitNotes') {
			styles[key as StyleField] = value;
		} else rest[key] = value;
	}
	return { styles, rest: rest as Omit<T, StyleField | 'fitNotes'> };
}

/** The service methods before they return promises. `better-sqlite3` works in sync mode. */
type SyncItemService = {
	[K in keyof ItemService]: (
		...args: Parameters<ItemService[K]>
	) => Awaited<ReturnType<ItemService[K]>>;
};

/** Wraps each method, so a throw becomes a rejected promise. */
function promisify(sync: SyncItemService): ItemService {
	const wrapped = Object.fromEntries(
		Object.entries(sync).map(([name, method]) => [
			name,
			(...args: unknown[]) =>
				new Promise((resolve) => resolve((method as (...a: unknown[]) => unknown)(...args)))
		])
	);
	return wrapped as unknown as ItemService;
}

/** Makes the item service of one user on a database. */
export function createItemService(db: Db, ownerId: string): ItemService {
	if (!ownerId) throw new Error('An item service needs an owner id.');
	const newId = monotonicFactory();
	const mine = eq(item.ownerId, ownerId);

	/** An ISO time that is later than `after`, even in the same millisecond. */
	const nextTime = (after?: string): string => {
		let ms = Date.now();
		if (after) ms = Math.max(ms, Date.parse(after) + 1);
		return new Date(ms).toISOString();
	};

	const loadRow = (conn: Conn, id: string): ItemRow | undefined =>
		conn
			.select()
			.from(item)
			.where(and(eq(item.id, id), mine))
			.get();

	/** The other items of the group of `row`, in group order. */
	const siblingsOf = (conn: Conn, row: ItemRow): Item[] => {
		const rows = conn
			.select()
			.from(item)
			.where(and(mine, eq(item.groupId, row.groupId), sql`${item.id} <> ${row.id}`))
			.all();
		return hydrate(conn, rows).map(toItem).sort(compareVariants);
	};

	const withVariants = (conn: Conn, row: ItemRow): ItemDetail => ({
		...hydrate(conn, [row])[0],
		variants: siblingsOf(conn, row)
	});

	const detailOf = (conn: Conn, id: string): ItemDetail => {
		const row = loadRow(conn, id);
		if (!row) throw new NotFoundError('item', id);
		return withVariants(conn, row);
	};

	/** Writes the group fields of `row` to the other items of its group. */
	const syncGroup = (tx: Tx, row: ItemRow, stamp: string): void => {
		tx.update(item)
			.set({ ...groupFieldsOf(row), ...sharedStylesOf(row), updatedAt: stamp })
			.where(and(mine, eq(item.groupId, row.groupId), sql`${item.id} <> ${row.id}`))
			.run();
	};

	/** The group ids of the groups that match, in search order, with limit and offset. */
	const matchingGroupIds = (parsed: ItemFiltersParsed, paged: boolean): string[] => {
		const first = db
			.select({
				groupId: item.groupId,
				rank: sql<number>`min(${categoryRank})`.as('rank'),
				section: sql<string>`min(lower(${item.section}))`.as('section_key'),
				name: sql<string>`min(lower(${item.name}))`.as('name_key'),
				firstId: sql<string>`min(${item.id})`.as('first_id')
			})
			.from(item)
			.where(and(...filterConditions(ownerId, parsed)))
			.groupBy(item.groupId)
			.as('g');
		const query = db
			.select({ groupId: first.groupId })
			.from(first)
			.orderBy(sql`rank`, sql`section_key`, sql`name_key`, sql`first_id`);
		const rows = paged ? query.limit(parsed.limit).offset(parsed.offset).all() : query.all();
		return rows.map((row) => row.groupId);
	};

	/** Sets the tag rows of an item and removes tag rows that no item uses. */
	const setTags = (tx: Tx, itemId: string, names: readonly string[]): void => {
		tx.delete(itemTag).where(eq(itemTag.itemId, itemId)).run();
		const unique = [...new Set(names)];
		if (unique.length > 0) {
			tx.insert(tag)
				.values(unique.map((name) => ({ ownerId, name })))
				.onConflictDoNothing()
				.run();
			const ids = tx
				.select({ id: tag.id })
				.from(tag)
				.where(and(eq(tag.ownerId, ownerId), inArray(tag.name, unique)))
				.all();
			tx.insert(itemTag)
				.values(ids.map((row) => ({ itemId, tagId: row.id })))
				.run();
		}
		tx.delete(tag)
			.where(
				and(
					eq(tag.ownerId, ownerId),
					notInArray(tag.id, tx.select({ id: itemTag.tagId }).from(itemTag))
				)
			)
			.run();
	};

	const setArchived = (id: string, archive: boolean): ItemDetail =>
		db.transaction((tx) => {
			const row = loadRow(tx, id);
			if (!row) throw new NotFoundError('item', id);
			if (archive === (row.archivedAt !== null)) return withVariants(tx, row);
			const stamp = nextTime(row.updatedAt);
			tx.update(item)
				.set({ archivedAt: archive ? stamp : null, updatedAt: stamp })
				.where(eq(item.id, id))
				.run();
			return detailOf(tx, id);
		});

	const sync: SyncItemService = {
		search(filters: ItemFilters = {}) {
			const parsed = parseOrThrow(itemFiltersSchema, filters);
			const rows = db
				.select()
				.from(item)
				.where(and(...filterConditions(ownerId, parsed)))
				.orderBy(categoryRank, sql`lower(${item.section})`, sql`lower(${item.name})`, asc(item.id))
				.limit(parsed.limit)
				.offset(parsed.offset)
				.all();
			return hydrate(db, rows).map(toItem);
		},

		count(filters: ItemFilters = {}) {
			const parsed = parseOrThrow(itemFiltersSchema, filters);
			const row = db
				.select({ total: sql<number>`count(*)` })
				.from(item)
				.where(and(...filterConditions(ownerId, parsed)))
				.get();
			return row?.total ?? 0;
		},

		get(id) {
			const row = loadRow(db, id);
			return row ? withVariants(db, row) : null;
		},

		getMany(ids) {
			const unique = [...new Set(ids)];
			const rows: ItemRow[] = [];
			for (const part of chunks(unique)) {
				rows.push(
					...db
						.select()
						.from(item)
						.where(and(mine, inArray(item.id, part)))
						.all()
				);
			}
			const byId = new Map(hydrate(db, rows).map((entry) => [entry.id, toItem(entry)]));
			return unique.flatMap((id) => byId.get(id) ?? []);
		},

		create(input: ItemCreate) {
			const data = parseOrThrow(itemCreateSchema, input);
			const sized = sizeOrThrow(data.category, data.section, data);
			const styled = stylesOrThrow(data.category, data.section, splitStyles(data).styles);
			return db.transaction((tx) => {
				const fitted = resolveFitStatus(data.fitStatus, sized, loadCurrentSizes(tx, ownerId));
				const home = data.locationId
					? activeLocationOrThrow(tx, ownerId, data.locationId)
					: ensureDefaultLocation(tx, ownerId);
				const id = newId();
				const stamp = nextTime();
				tx.insert(item)
					.values({
						id,
						ownerId,
						groupId: id,
						locationId: home.id,
						...wearChanges(data.wear),
						category: data.category,
						section: canonicalSection(data.category, data.section),
						name: data.name,
						brand: data.brand ?? null,
						model: data.model ?? null,
						color: data.color,
						colorSecondary: data.colorSecondary ?? null,
						...sized,
						...styled,
						...fitted,
						quantity: data.quantity,
						unit: data.unit ?? defaultUnit(data.category, data.section),
						status: data.status,
						notes: data.notes,
						acquiredOn: data.acquiredOn ?? null,
						archivedAt: null,
						createdAt: stamp,
						updatedAt: stamp
					})
					.run();
				setTags(tx, id, data.tags);
				return detailOf(tx, id);
			});
		},

		update(id: string, patch: ItemUpdate) {
			const data = parseOrThrow(itemUpdateSchema, patch);
			return db.transaction((tx) => {
				const row = loadRow(tx, id);
				if (!row) throw new NotFoundError('item', id);
				const { tags, sizeSystem, size, sizeWidth, fitStatus, locationId, wear, ...others } = data;
				const { styles, rest: fields } = splitStyles(others);
				const changes: Partial<typeof item.$inferInsert> = {};
				for (const [key, value] of Object.entries(fields)) {
					if (value !== undefined) Object.assign(changes, { [key]: value });
				}
				if (locationId !== undefined) {
					changes.locationId = activeLocationOrThrow(tx, ownerId, locationId).id;
				}
				Object.assign(changes, wearChanges(wear));
				Object.assign(
					changes,
					sizeOrThrow(
						fields.category ?? row.category,
						fields.section ?? row.section,
						{ sizeSystem, size, sizeWidth },
						row
					)
				);
				const styled = stylesOrThrow(
					fields.category ?? row.category,
					fields.section ?? row.section,
					styles,
					row.heel
				);
				Object.assign(changes, styled);
				const sized = {
					sizeSystem: changes.sizeSystem ?? null,
					size: changes.size ?? null,
					sizeWidth: changes.sizeWidth ?? null
				};
				Object.assign(
					changes,
					resolveFitStatus(fitStatus, sized, loadCurrentSizes(tx, ownerId), row)
				);
				if (fields.category !== undefined || fields.section !== undefined) {
					changes.section = canonicalSection(
						fields.category ?? row.category,
						fields.section ?? row.section
					);
				}
				changes.updatedAt = nextTime(row.updatedAt);
				tx.update(item).set(changes).where(eq(item.id, id)).run();
				if (
					GROUP_FIELDS.some((field) => fields[field] !== undefined) ||
					SHARED_STYLE_FIELDS.some((field) => styled[field] !== undefined)
				) {
					const changed = loadRow(tx, id);
					if (changed) syncGroup(tx, changed, changes.updatedAt);
				}
				if (tags !== undefined) setTags(tx, id, tags);
				return detailOf(tx, id);
			});
		},

		archive(id) {
			return setArchived(id, true);
		},

		unarchive(id) {
			return setArchived(id, false);
		},

		listSections() {
			const rows = db
				.select({
					category: item.category,
					section: item.section,
					count: sql<number>`count(*)`
				})
				.from(item)
				.where(and(mine, isNull(item.archivedAt)))
				.groupBy(item.category, item.section)
				.all();
			const result: CategorySections[] = CATEGORIES.map((category) => {
				const counts = rows.filter((row) => row.category === category);
				const defaults = DEFAULT_SECTIONS[category].map((section) => ({
					section,
					count: counts.find((row) => row.section === section)?.count ?? 0,
					isDefault: true
				}));
				const others = counts
					.filter((row) => !isDefaultSection(category, row.section))
					.map((row) => ({ section: row.section, count: row.count, isDefault: false }))
					.sort((a, b) => a.section.localeCompare(b.section));
				return {
					category,
					label: CATEGORY_LABELS[category],
					count: counts.reduce((sum, row) => sum + row.count, 0),
					sections: [...defaults, ...others]
				};
			});
			return result;
		},

		listTags() {
			const rows: TagCount[] = db
				.select({ name: tag.name, count: sql<number>`count(*)` })
				.from(itemTag)
				.innerJoin(tag, eq(tag.id, itemTag.tagId))
				.innerJoin(item, eq(item.id, itemTag.itemId))
				.where(and(mine, isNull(item.archivedAt)))
				.groupBy(tag.id)
				.all();
			return rows.sort((a, b) => a.name.localeCompare(b.name));
		},

		listColors() {
			const rows = db
				.select({ color: item.color, secondary: item.colorSecondary })
				.from(item)
				.where(and(mine, isNull(item.archivedAt)))
				.all();
			const seen = new Map<string, string>();
			for (const value of rows.flatMap((row) => [row.color, row.secondary ?? ''])) {
				const trimmedValue = value.trim();
				if (trimmedValue === '') continue;
				const key = trimmedValue.toLowerCase();
				const old = seen.get(key);
				if (old === undefined || trimmedValue < old) seen.set(key, trimmedValue);
			}
			return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
		},

		listFieldValues() {
			const rows = db
				.select({ brand: item.brand })
				.from(item)
				.where(and(mine, isNull(item.archivedAt)))
				.all();
			return {
				brands: distinctValues(rows.map((row) => row.brand))
			};
		},

		searchGroups(filters: ItemFilters = {}) {
			const parsed = parseOrThrow(itemFiltersSchema, filters);
			const groupIds = matchingGroupIds(parsed, true);
			if (groupIds.length === 0) return [];
			const rows: ItemRow[] = [];
			for (const part of chunks(groupIds)) {
				rows.push(
					...db
						.select()
						.from(item)
						.where(and(...filterConditions(ownerId, parsed), inArray(item.groupId, part)))
						.all()
				);
			}
			const byGroup = new Map<string, Item[]>();
			for (const entry of hydrate(db, rows).map(toItem)) {
				const list = byGroup.get(entry.groupId) ?? [];
				list.push(entry);
				byGroup.set(entry.groupId, list);
			}
			return groupIds.flatMap((groupId) => {
				const variants = (byGroup.get(groupId) ?? []).sort(compareVariants);
				if (variants.length === 0) return [];
				const base = variants[0];
				return [{ groupId, ...groupFieldsOf(base), variants }];
			});
		},

		countGroups(filters: ItemFilters = {}) {
			const parsed = parseOrThrow(itemFiltersSchema, filters);
			const row = db
				.select({ total: sql<number>`count(distinct ${item.groupId})` })
				.from(item)
				.where(and(...filterConditions(ownerId, parsed)))
				.get();
			return row?.total ?? 0;
		},

		addVariant(baseId: string, input: VariantCreate) {
			const data = parseOrThrow(variantCreateSchema, input);
			return db.transaction((tx) => {
				const base = loadRow(tx, baseId);
				if (!base) throw new NotFoundError('item', baseId);
				const sized = sizeOrThrow(base.category, base.section, data);
				const styled = stylesOrThrow(base.category, base.section, {
					fit: data.fit,
					fitNotes: data.fitNotes
				});
				const fitted = resolveFitStatus(data.fitStatus, sized, loadCurrentSizes(tx, ownerId));
				const home = data.locationId
					? activeLocationOrThrow(tx, ownerId, data.locationId).id
					: (base.locationId ?? ensureDefaultLocation(tx, ownerId).id);
				const id = newId();
				const stamp = nextTime();
				tx.insert(item)
					.values({
						id,
						ownerId,
						groupId: base.groupId,
						locationId: home,
						...wearChanges(data.wear),
						...groupFieldsOf(base),
						...sharedStylesOf(base),
						color: data.color,
						colorSecondary: data.colorSecondary ?? null,
						...sized,
						...styled,
						...fitted,
						quantity: data.quantity,
						unit: data.unit ?? base.unit,
						status: data.status,
						notes: data.notes,
						acquiredOn: data.acquiredOn ?? null,
						archivedAt: null,
						createdAt: stamp,
						updatedAt: stamp
					})
					.run();
				setTags(tx, id, data.tags);
				return detailOf(tx, id);
			});
		},

		joinGroup(id: string, targetId: string) {
			return db.transaction((tx) => {
				const row = loadRow(tx, id);
				if (!row) throw new NotFoundError('item', id);
				const target = loadRow(tx, targetId);
				if (!target) throw new NotFoundError('item', targetId);
				if (id === targetId) {
					throw new ValidationError([
						{ path: 'targetId', message: 'An item cannot join its own group.' }
					]);
				}
				if (row.groupId === target.groupId) return withVariants(tx, row);
				tx.update(item)
					.set({
						...groupFieldsOf(target),
						...sharedStylesOf(target),
						groupId: target.groupId,
						updatedAt: nextTime(row.updatedAt)
					})
					.where(eq(item.id, id))
					.run();
				return detailOf(tx, id);
			});
		},

		leaveGroup(id: string) {
			return db.transaction((tx) => {
				const row = loadRow(tx, id);
				if (!row) throw new NotFoundError('item', id);
				if (siblingsOf(tx, row).length === 0) return withVariants(tx, row);
				// The new group id is the item id, unless that id names the old group still.
				const groupId = row.groupId === id ? newId() : id;
				tx.update(item)
					.set({ groupId, updatedAt: nextTime(row.updatedAt) })
					.where(eq(item.id, id))
					.run();
				return detailOf(tx, id);
			});
		},

		bulkUpdate(ids, patch) {
			const data = parseOrThrow(bulkUpdateSchema, patch);
			const unique = [...new Set(ids)];
			if (unique.length > MAX_BULK_IDS) {
				throw new ValidationError([
					{ path: 'ids', message: `Give at most ${MAX_BULK_IDS} items at once.` }
				]);
			}
			return db.transaction((tx) => {
				const found = new Set<string>();
				for (const part of chunks(unique)) {
					for (const row of tx
						.select({ id: item.id })
						.from(item)
						.where(and(mine, inArray(item.id, part)))
						.all()) {
						found.add(row.id);
					}
				}
				const missing = unique.find((id) => !found.has(id));
				if (missing !== undefined) throw new NotFoundError('item', missing);
				const changes: Partial<typeof item.$inferInsert> = {
					...wearChanges(data.wear),
					updatedAt: nextTime()
				};
				if (data.locationId !== undefined) {
					changes.locationId = activeLocationOrThrow(tx, ownerId, data.locationId).id;
				}
				if (unique.length === 0) return 0;
				for (const part of chunks(unique)) {
					tx.update(item)
						.set(changes)
						.where(and(mine, inArray(item.id, part)))
						.run();
				}
				return unique.length;
			});
		},

		markClean(locationId) {
			return db.transaction((tx) => {
				if (locationId !== undefined && !loadLocation(tx, ownerId, locationId)) {
					throw new NotFoundError('location', locationId);
				}
				return tx
					.update(item)
					.set({ wear: 'clean', updatedAt: nextTime() })
					.where(
						and(
							mine,
							locationId === undefined ? undefined : eq(item.locationId, locationId),
							eq(item.wear, 'dirty'),
							isNull(item.archivedAt)
						)
					)
					.run().changes;
			});
		}
	};

	return promisify(sync);
}
