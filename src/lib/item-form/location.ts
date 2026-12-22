// The location of a new item and the wear state, for the item forms. Client and server.

import type { Location } from '../shared/locations';
import { WEAR_STATES, type Wear } from '../shared/wear';
import { formatDate } from '../components/item/item-view';

/**
 * The location that quick add starts on. The first one that names a live location wins:
 * 1. the `location` parameter of the add address (the closet showed exactly one location),
 * 2. the current location of the profile,
 * 3. the default location.
 * The closet filter comes first because it is the most specific: the user looked at that
 * location when they tapped Add. Gives '' when the list is empty.
 */
export function quickAddLocation(
	locations: readonly Pick<Location, 'id' | 'isDefault'>[],
	options: { param?: string | null; currentId?: string | null }
): string {
	const live = (id: string | null | undefined) =>
		id ? locations.find((entry) => entry.id === id)?.id : undefined;
	return (
		live(options.param) ??
		live(options.currentId) ??
		locations.find((entry) => entry.isDefault)?.id ??
		locations[0]?.id ??
		''
	);
}

/** True when `value` is a wear state. */
export function isWear(value: unknown): value is Wear {
	return typeof value === 'string' && (WEAR_STATES as readonly string[]).includes(value);
}

/** "Last worn Mar 4, 2026", or null when the item was never marked dirty. */
export function lastWornText(lastWornAt: string | null): string | null {
	return lastWornAt ? `Last worn ${formatDate(lastWornAt.slice(0, 10))}` : null;
}

/** The name of a location by id. "Unknown location" when it is not in the list (archived). */
export function locationName(
	locations: readonly Pick<Location, 'id' | 'name'>[],
	id: string
): string {
	return locations.find((entry) => entry.id === id)?.name ?? 'Unknown location';
}
