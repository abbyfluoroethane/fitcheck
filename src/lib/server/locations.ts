// The location service: the places where a user keeps clothes (src/lib/shared/locations.ts).
// The web UI and the MCP tools call only this service for locations.
//
// It writes the table location, and nothing else. It reads and moves items only through
// items.ts (countItemsByLocation, moveAllItems), and clears the current location of the profile
// only through profile.ts (clearCurrentLocation), in its own transaction. The same way, items.ts
// and profile.ts read locations through the helpers here, and items.ts asks ensureDefaultLocation
// for the default, so this file stays the one writer of location.
//
// A service belongs to one user. Another user's location acts as an unknown id.
//
// The rules: a user always has one default location that is not archived. A user who has none
// gets `Closet` the first time one is needed (list, create, getDefault, an item write). Names are
// unique among the locations that are not archived, ignoring case. A location is never deleted.

import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { monotonicFactory } from 'ulid';
import { z } from 'zod';
import {
	compareLocations,
	DEFAULT_LOCATION_NAME,
	locationNameSchema,
	nameTaken,
	type Location
} from '../shared/locations';
import { schema, type Db } from './db';
import type { LocationRow } from './db/schema';
import { NotFoundError, ValidationError } from './errors';
import { countItemsByLocation, moveAllItems } from './items';
import { clearCurrentLocation } from './profile';
import { parseOrThrow } from './validate';

export interface LocationService {
	/**
	 * The locations of the user in display order, each with itemCount (items that are not
	 * archived). Archived locations show only with includeArchived. Makes `Closet` when the user
	 * has no location yet.
	 */
	list(options?: { includeArchived?: boolean }): Promise<Location[]>;

	/** One location, archived ones too, with itemCount. Null when the id is unknown. */
	get(id: string): Promise<Location | null>;

	/** The default location. Makes `Closet` when the user has no location yet. */
	getDefault(): Promise<Location>;

	/**
	 * Makes a location at the end of the list. Not the default, unless it is the first.
	 * Throws ValidationError when the name is empty, too long, or taken (ignoring case).
	 */
	create(name: string): Promise<Location>;

	/**
	 * Renames a location. The items stay, because they hold the id.
	 * Throws NotFoundError when the id is unknown or archived. Throws ValidationError when the
	 * name is not valid or taken.
	 */
	rename(id: string, name: string): Promise<Location>;

	/**
	 * Sets the order. `ids` lists every location that is not archived, each one time, in the new
	 * order. Gives the list as list() does. Throws ValidationError when `ids` is not that set.
	 */
	reorder(ids: readonly string[]): Promise<Location[]>;

	/**
	 * Makes a location the default, the one new items go to. The old default stops being it.
	 * Throws NotFoundError when the id is unknown or archived.
	 */
	setDefault(id: string): Promise<Location>;

	/**
	 * Moves every item of the location, archived items too, to `moveToId`, then archives it, in
	 * one transaction. When it is the current location of the profile, the profile has no current
	 * location after. Throws NotFoundError when `id` is unknown or archived. Throws
	 * ValidationError when it is the default, or `moveToId` is unknown, archived or the same.
	 */
	archive(id: string, moveToId: string): Promise<{ location: Location; moved: number }>;
}

const { location } = schema;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Conn = Db | Tx;

/** The shape of a row for the UI and the MCP tools. */
export function toLocation(row: LocationRow, itemCount?: number): Location {
	const out: Location = {
		id: row.id,
		name: row.name,
		sortOrder: row.sortOrder,
		isDefault: row.isDefault,
		archivedAt: row.archivedAt,
		createdAt: row.createdAt
	};
	if (itemCount !== undefined) out.itemCount = itemCount;
	return out;
}

/** A location of the owner, archived ones too. Undefined when the id is unknown. */
export function loadLocation(conn: Conn, ownerId: string, id: string): LocationRow | undefined {
	return conn
		.select()
		.from(location)
		.where(and(eq(location.id, id), eq(location.ownerId, ownerId)))
		.get();
}

/** Every location of the owner, archived ones too, in display order. */
export function loadLocations(conn: Conn, ownerId: string): LocationRow[] {
	return conn
		.select()
		.from(location)
		.where(eq(location.ownerId, ownerId))
		.orderBy(asc(location.sortOrder), asc(location.name), asc(location.id))
		.all();
}

const newLocationId = monotonicFactory();

/**
 * The default location of the owner. Makes `Closet` when the owner has no location that is not
 * archived. When the owner has locations but none is the default (it should not happen), the
 * first one becomes the default. items.ts calls this to place a new item.
 */
export function ensureDefaultLocation(conn: Conn, ownerId: string): LocationRow {
	const rows = loadLocations(conn, ownerId).filter((row) => row.archivedAt === null);
	const found = rows.find((row) => row.isDefault);
	if (found) return found;
	if (rows.length > 0) {
		conn.update(location).set({ isDefault: true }).where(eq(location.id, rows[0].id)).run();
		return { ...rows[0], isDefault: true };
	}
	const row: LocationRow = {
		id: newLocationId(),
		ownerId,
		name: DEFAULT_LOCATION_NAME,
		sortOrder: 0,
		isDefault: true,
		createdAt: new Date().toISOString(),
		archivedAt: null
	};
	conn.insert(location).values(row).run();
	return row;
}

/**
 * Checks that `id` names a location of the owner that is not archived, for an item or profile
 * write. Throws a ValidationError at `path` that lists the names of the locations otherwise.
 */
export function activeLocationOrThrow(
	conn: Conn,
	ownerId: string,
	id: string,
	path = 'locationId'
): LocationRow {
	const row = loadLocation(conn, ownerId, id);
	if (row && row.archivedAt === null) return row;
	const names = loadLocations(conn, ownerId)
		.filter((entry) => entry.archivedAt === null)
		.map((entry) => entry.name);
	const choices = names.length > 0 ? ` Choose one of: ${names.join(', ')}.` : '';
	throw new ValidationError([
		{
			path,
			message: row
				? `The location ${row.name} is archived.${choices}`
				: `No location with id ${id}.${choices}`
		}
	]);
}

/** The service methods before they return promises. `better-sqlite3` works in sync mode. */
type SyncLocationService = {
	[K in keyof LocationService]: (
		...args: Parameters<LocationService[K]>
	) => Awaited<ReturnType<LocationService[K]>>;
};

/** Makes the location service of one user on a database. */
export function createLocationService(db: Db, ownerId: string): LocationService {
	if (!ownerId) throw new Error('A location service needs an owner id.');
	const mine = eq(location.ownerId, ownerId);

	const withCount = (conn: Conn, row: LocationRow): Location =>
		toLocation(row, countItemsByLocation(conn, ownerId).get(row.id) ?? 0);

	const listAll = (conn: Conn, includeArchived: boolean): Location[] => {
		ensureDefaultLocation(conn, ownerId);
		const counts = countItemsByLocation(conn, ownerId);
		return loadLocations(conn, ownerId)
			.filter((row) => includeArchived || row.archivedAt === null)
			.map((row) => toLocation(row, counts.get(row.id) ?? 0))
			.sort(compareLocations);
	};

	/** A location that is not archived, or NotFoundError. */
	const activeOrNotFound = (conn: Conn, id: string): LocationRow => {
		const row = loadLocation(conn, ownerId, id);
		if (!row || row.archivedAt !== null) throw new NotFoundError('location', id);
		return row;
	};

	const checkName = (conn: Conn, raw: string, exceptId?: string): string => {
		const { name } = parseOrThrow(z.object({ name: locationNameSchema }), { name: raw });
		const active = loadLocations(conn, ownerId).filter((row) => row.archivedAt === null);
		if (nameTaken(active, name, exceptId)) {
			throw new ValidationError([
				{ path: 'name', message: `A location named ${name} exists already. Choose another name.` }
			]);
		}
		return name;
	};

	const sync: SyncLocationService = {
		list(options = {}) {
			return db.transaction((tx) => listAll(tx, options.includeArchived ?? false));
		},

		get(id) {
			const row = loadLocation(db, ownerId, id);
			return row ? withCount(db, row) : null;
		},

		getDefault() {
			return db.transaction((tx) => withCount(tx, ensureDefaultLocation(tx, ownerId)));
		},

		create(raw) {
			return db.transaction((tx) => {
				ensureDefaultLocation(tx, ownerId);
				const name = checkName(tx, raw);
				const last = tx
					.select({ max: sql<number | null>`max(${location.sortOrder})` })
					.from(location)
					.where(mine)
					.get();
				const row: LocationRow = {
					id: newLocationId(),
					ownerId,
					name,
					sortOrder: (last?.max ?? -1) + 1,
					isDefault: false,
					createdAt: new Date().toISOString(),
					archivedAt: null
				};
				tx.insert(location).values(row).run();
				return toLocation(row, 0);
			});
		},

		rename(id, raw) {
			return db.transaction((tx) => {
				activeOrNotFound(tx, id);
				const name = checkName(tx, raw, id);
				tx.update(location).set({ name }).where(eq(location.id, id)).run();
				return withCount(tx, activeOrNotFound(tx, id));
			});
		},

		reorder(ids) {
			return db.transaction((tx) => {
				ensureDefaultLocation(tx, ownerId);
				const active = loadLocations(tx, ownerId).filter((row) => row.archivedAt === null);
				const known = new Set(active.map((row) => row.id));
				const unique = new Set(ids);
				if (
					unique.size !== ids.length ||
					ids.length !== active.length ||
					ids.some((id) => !known.has(id))
				) {
					throw new ValidationError([
						{ path: 'ids', message: 'List every location that is not archived, each one time.' }
					]);
				}
				ids.forEach((id, index) => {
					tx.update(location).set({ sortOrder: index }).where(eq(location.id, id)).run();
				});
				return listAll(tx, false);
			});
		},

		setDefault(id) {
			return db.transaction((tx) => {
				activeOrNotFound(tx, id);
				tx.update(location)
					.set({ isDefault: false })
					.where(and(mine, eq(location.isDefault, true)))
					.run();
				tx.update(location).set({ isDefault: true }).where(eq(location.id, id)).run();
				return withCount(tx, activeOrNotFound(tx, id));
			});
		},

		archive(id, moveToId) {
			return db.transaction((tx) => {
				const row = activeOrNotFound(tx, id);
				if (row.isDefault) {
					throw new ValidationError([
						{
							path: 'id',
							message: `${row.name} is the default location. Make another location the default first.`
						}
					]);
				}
				if (moveToId === id) {
					throw new ValidationError([
						{ path: 'moveToId', message: 'Choose another location for the items.' }
					]);
				}
				const target = activeLocationOrThrow(tx, ownerId, moveToId, 'moveToId');
				const moved = moveAllItems(tx, ownerId, id, target.id);
				clearCurrentLocation(tx, ownerId, id);
				tx.update(location)
					.set({ archivedAt: new Date().toISOString(), isDefault: false })
					.where(and(eq(location.id, id), isNull(location.archivedAt)))
					.run();
				const archived = loadLocation(tx, ownerId, id);
				if (!archived) throw new NotFoundError('location', id);
				return { location: toLocation(archived, 0), moved };
			});
		}
	};

	const wrap =
		<A extends unknown[], R>(method: (...args: A) => R) =>
		(...args: A): Promise<R> =>
			new Promise((resolve) => resolve(method(...args)));
	return {
		list: wrap(sync.list),
		get: wrap(sync.get),
		getDefault: wrap(sync.getDefault),
		create: wrap(sync.create),
		rename: wrap(sync.rename),
		reorder: wrap(sync.reorder),
		setDefault: wrap(sync.setDefault),
		archive: wrap(sync.archive)
	};
}
