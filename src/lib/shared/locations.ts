// Locations: the places where the clothes are, such as a closet, a dresser or a storage bin.
// Each user makes their own list. Each variant is in one location. Client and server.
//
// Rules (the location service keeps them):
// - A user always has at least one location that is not archived, and exactly one default.
//   A user who has none gets DEFAULT_LOCATION_NAME the first time one is needed.
// - Names are unique per user among the locations that are not archived, ignoring case.
// - An archived location is empty. It is never deleted.

import { z } from 'zod';

export const LOCATION_NAME_MAX = 60;

/** The name of the location that the service makes for a user who has none. */
export const DEFAULT_LOCATION_NAME = 'Closet';

/** One location as the UI and the MCP tools see it. */
export interface Location {
	/** ULID. */
	id: string;
	name: string;
	/** Display order, from 0. Lists come in this order. */
	sortOrder: number;
	/** True on exactly one location of a user: new items go there. */
	isDefault: boolean;
	/** ISO 8601 UTC datetime. Null when the location is not archived. */
	archivedAt: string | null;
	/** ISO 8601 UTC datetime. */
	createdAt: string;
	/** The count of items in the location that are not archived. Set by LocationService.list. */
	itemCount?: number;
}

/** A location name: trimmed, 1 to 60 characters. */
export const locationNameSchema = z
	.string()
	.trim()
	.min(1, 'Enter a name for the location.')
	.max(LOCATION_NAME_MAX, `Keep the name under ${LOCATION_NAME_MAX} characters`);

/** A location id in an input. The service checks that it is the owner's. */
export const locationIdSchema = z.string().trim().min(1, 'Choose a location').max(40);

const key = (text: string) => text.trim().toLowerCase();

/**
 * Finds a location by id, or by name ignoring case. An id match wins over a name match.
 * Undefined when none matches. For MCP inputs and the import, which take an id or a name.
 */
export function findLocation<T extends Pick<Location, 'id' | 'name'>>(
	locations: readonly T[],
	idOrName: string
): T | undefined {
	const wanted = idOrName.trim();
	return (
		locations.find((entry) => entry.id === wanted) ??
		locations.find((entry) => key(entry.name) === key(wanted))
	);
}

/** True when `name` is taken by another location in the list, ignoring case. */
export function nameTaken(
	locations: readonly Pick<Location, 'id' | 'name'>[],
	name: string,
	exceptId?: string
): boolean {
	return locations.some((entry) => entry.id !== exceptId && key(entry.name) === key(name));
}

/** Locations in display order: sortOrder, then name, then id. */
export function compareLocations(
	a: Pick<Location, 'id' | 'name' | 'sortOrder'>,
	b: Pick<Location, 'id' | 'name' | 'sortOrder'>
): number {
	return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/** The names of the locations, in order, as a list for an error message: "Closet, Dresser". */
export function locationNamesText(locations: readonly Pick<Location, 'name'>[]): string {
	return locations.map((entry) => entry.name).join(', ');
}
