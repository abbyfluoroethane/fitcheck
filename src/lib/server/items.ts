// The item service. The web UI and the MCP tools call ONLY this service to read and write
// items. They do not use the database directly.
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
	itemCreateSchema,
	itemFiltersSchema,
	itemUpdateSchema,
	type CategorySections,
	type Item,
	type ItemCreate,
	type ItemDetail,
	type ItemFilters,
	type ItemFiltersParsed,
	type ItemUpdate,
	type Photo,
	type TagCount,
	type FieldValues
} from '../shared/types';
import { schema, type Db } from './db';
import { NotFoundError } from './errors';
import { parseOrThrow } from './validate';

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
	 * spelling when one matches (canonicalSection).
	 * Throws ValidationError when the input is not valid.
	 */
	create(input: ItemCreate): Promise<ItemDetail>;

	/**
	 * Changes the given fields of an item and sets updatedAt. A field that is absent does not
	 * change. `tags`, when present, replaces the full tag list.
	 * Throws NotFoundError when the id is unknown. Throws ValidationError when the input is not
	 * valid.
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
	 * Lists the different brands, sizes and fits of the items that are not archived, A to Z.
	 * Values that differ only in case show one time. For the combobox hints of the forms.
	 */
	listFieldValues(): Promise<FieldValues>;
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

const { item, itemTag, photo, tag } = schema;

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

function filterConditions(filters: ItemFiltersParsed): SQL[] {
	const conditions: SQL[] = [];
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
	if (filters.tag) {
		conditions.push(
			sql`exists (select 1 from ${itemTag} join ${tag} on ${tag.id} = ${itemTag.tagId} where ${itemTag.itemId} = ${item.id} and ${tag.name} = ${filters.tag})`
		);
	}
	if (filters.text) {
		const pattern = likePattern(filters.text);
		const parts = [
			item.name,
			item.section,
			item.color,
			item.notes,
			sql`coalesce(${item.brand}, '')`,
			sql`coalesce(${item.colorSecondary}, '')`,
			sql`coalesce(${item.fit}, '')`
		].map((column) => like(column, pattern));
		parts.push(
			sql`exists (select 1 from ${itemTag} join ${tag} on ${tag.id} = ${itemTag.tagId} where ${itemTag.itemId} = ${item.id} and ${like(tag.name, pattern)})`
		);
		conditions.push(sql`(${sql.join(parts, sql` or `)})`);
	}
	return conditions;
}

type ItemRow = typeof item.$inferSelect;

function toPhoto(row: typeof photo.$inferSelect): Photo {
	return {
		id: row.id,
		itemId: row.itemId,
		isPrimary: row.isPrimary,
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

/** Loads tags and photos of the given rows in a fixed number of queries per chunk. */
function hydrate(conn: Conn, rows: ItemRow[]): ItemDetail[] {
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
			tags: (tagsByItem.get(row.id) ?? []).sort((a, b) => a.localeCompare(b)),
			primaryPhotoId: photos.find((entry) => entry.isPrimary)?.id ?? null,
			photos
		};
	});
}

/** Drops the photos. For lists, which do not carry them. */
function toItem(detail: ItemDetail): Item {
	const { photos, ...rest } = detail;
	void photos;
	return rest;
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

/** Makes the item service on a database. */
export function createItemService(db: Db): ItemService {
	const newId = monotonicFactory();

	/** An ISO time that is later than `after`, even in the same millisecond. */
	const nextTime = (after?: string): string => {
		let ms = Date.now();
		if (after) ms = Math.max(ms, Date.parse(after) + 1);
		return new Date(ms).toISOString();
	};

	const loadRow = (conn: Conn, id: string): ItemRow | undefined =>
		conn.select().from(item).where(eq(item.id, id)).get();

	const detailOf = (conn: Conn, id: string): ItemDetail => {
		const row = loadRow(conn, id);
		if (!row) throw new NotFoundError('item', id);
		return hydrate(conn, [row])[0];
	};

	/** Sets the tag rows of an item and removes tag rows that no item uses. */
	const setTags = (tx: Tx, itemId: string, names: readonly string[]): void => {
		tx.delete(itemTag).where(eq(itemTag.itemId, itemId)).run();
		const unique = [...new Set(names)];
		if (unique.length > 0) {
			tx.insert(tag)
				.values(unique.map((name) => ({ name })))
				.onConflictDoNothing()
				.run();
			const ids = tx.select({ id: tag.id }).from(tag).where(inArray(tag.name, unique)).all();
			tx.insert(itemTag)
				.values(ids.map((row) => ({ itemId, tagId: row.id })))
				.run();
		}
		tx.delete(tag)
			.where(notInArray(tag.id, tx.select({ id: itemTag.tagId }).from(itemTag)))
			.run();
	};

	const setArchived = (id: string, archive: boolean): ItemDetail =>
		db.transaction((tx) => {
			const row = loadRow(tx, id);
			if (!row) throw new NotFoundError('item', id);
			if (archive === (row.archivedAt !== null)) return hydrate(tx, [row])[0];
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
				.where(and(...filterConditions(parsed)))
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
				.where(and(...filterConditions(parsed)))
				.get();
			return row?.total ?? 0;
		},

		get(id) {
			const row = loadRow(db, id);
			return row ? hydrate(db, [row])[0] : null;
		},

		getMany(ids) {
			const unique = [...new Set(ids)];
			const rows: ItemRow[] = [];
			for (const part of chunks(unique)) {
				rows.push(...db.select().from(item).where(inArray(item.id, part)).all());
			}
			const byId = new Map(hydrate(db, rows).map((entry) => [entry.id, toItem(entry)]));
			return unique.flatMap((id) => byId.get(id) ?? []);
		},

		create(input: ItemCreate) {
			const data = parseOrThrow(itemCreateSchema, input);
			return db.transaction((tx) => {
				const id = newId();
				const stamp = nextTime();
				tx.insert(item)
					.values({
						id,
						category: data.category,
						section: canonicalSection(data.category, data.section),
						name: data.name,
						brand: data.brand ?? null,
						color: data.color,
						colorSecondary: data.colorSecondary ?? null,
						size: data.size ?? null,
						fit: data.fit ?? null,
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
				const { tags, ...fields } = data;
				const changes: Partial<typeof item.$inferInsert> = {};
				for (const [key, value] of Object.entries(fields)) {
					if (value !== undefined) Object.assign(changes, { [key]: value });
				}
				if (fields.category !== undefined || fields.section !== undefined) {
					changes.section = canonicalSection(
						fields.category ?? row.category,
						fields.section ?? row.section
					);
				}
				changes.updatedAt = nextTime(row.updatedAt);
				tx.update(item).set(changes).where(eq(item.id, id)).run();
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
				.where(isNull(item.archivedAt))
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
				.where(isNull(item.archivedAt))
				.groupBy(tag.id)
				.all();
			return rows.sort((a, b) => a.name.localeCompare(b.name));
		},

		listColors() {
			const rows = db
				.select({ color: item.color, secondary: item.colorSecondary })
				.from(item)
				.where(isNull(item.archivedAt))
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
				.select({ brand: item.brand, size: item.size, fit: item.fit })
				.from(item)
				.where(isNull(item.archivedAt))
				.all();
			return {
				brands: distinctValues(rows.map((row) => row.brand)),
				sizes: distinctValues(rows.map((row) => row.size)),
				fits: distinctValues(rows.map((row) => row.fit))
			};
		}
	};

	return promisify(sync);
}
