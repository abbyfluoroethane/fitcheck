// The load logic of the laundry screen: every dirty item of every location. It takes the
// services, so a test needs no SvelteKit event.
//
// The screen shows one card for each dirty variant, not one card for a variant group. Dirty is
// per variant: the black tee can be in the hamper while the white one is clean. So the count is
// the count of garments to wash, and select mode marks exactly the chosen ones clean.

import { scanItems } from '../closet/scan';
import type { Services } from '../server/services';
import type { Location } from '../shared/locations';
import type { Item } from '../shared/types';

/** The dirty items of one location. */
export interface LaundryGroup {
	/** Null for items whose location is not in the list. That is not expected. */
	location: Pick<Location, 'id' | 'name'> | null;
	items: Item[];
}

export interface LaundryData {
	/** The locations of the user that are not archived, in order. */
	locations: Location[];
	/** Every dirty item that is not archived, in the order of the groups. */
	items: Item[];
	/** The dirty items by location, in the order of the locations. No group is empty. */
	groups: LaundryGroup[];
	/** True when the user has more than one location, so each group gets a heading. */
	grouped: boolean;
}

/**
 * Puts items in one group per location, in the order of `locations`. The items of a group keep
 * their order. Items of a location that is not in the list come last, in one group.
 */
export function groupByLocation(
	items: readonly Item[],
	locations: readonly Pick<Location, 'id' | 'name'>[]
): LaundryGroup[] {
	const groups: LaundryGroup[] = locations.map((location) => ({
		location: { id: location.id, name: location.name },
		items: items.filter((item) => item.locationId === location.id)
	}));
	const known = new Set(locations.map((location) => location.id));
	groups.push({ location: null, items: items.filter((item) => !known.has(item.locationId)) });
	return groups.filter((group) => group.items.length > 0);
}

export async function loadLaundry(
	services: Pick<Services, 'items' | 'locations'>
): Promise<LaundryData> {
	const [locations, dirty] = await Promise.all([
		services.locations.list(),
		scanItems(services.items, { wear: ['dirty'] })
	]);
	const groups = groupByLocation(dirty, locations);
	return {
		locations,
		items: groups.flatMap((group) => group.items),
		groups,
		grouped: locations.length > 1
	};
}
