// Reads every item that matches the filters, in pages. The item service has no filter for
// "no photo" and no order by date, so the overview and the closet read the list and work on it
// in memory.

import type { ItemService } from '../server/items';
import { MAX_SEARCH_LIMIT, type Item, type ItemFilters } from '../shared/types';

export const SCAN_PAGE = MAX_SEARCH_LIMIT;

/**
 * Gives the items that match `filters` and `keep`, in the search order. Stops after `max`
 * kept items, so a caller can tell when there are more.
 */
export async function scanItems(
	items: Pick<ItemService, 'search'>,
	filters: Omit<ItemFilters, 'limit' | 'offset'> = {},
	keep: (item: Item) => boolean = () => true,
	max = Number.POSITIVE_INFINITY
): Promise<Item[]> {
	const out: Item[] = [];
	for (let offset = 0; ; offset += SCAN_PAGE) {
		const page = await items.search({ ...filters, limit: SCAN_PAGE, offset });
		for (const item of page) {
			if (!keep(item)) continue;
			out.push(item);
			if (out.length >= max) return out;
		}
		if (page.length < SCAN_PAGE) return out;
	}
}
