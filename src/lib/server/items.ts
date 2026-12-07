// The item service. The web UI and the MCP tools call ONLY this service to read and write
// items. They do not use the database directly.
//
// Work package A implements createItemService. The interface is frozen: a change to it needs a
// note in the builder's report.

import type {
	CategorySections,
	Item,
	ItemCreate,
	ItemDetail,
	ItemFilters,
	ItemUpdate,
	TagCount
} from '../shared/types';
import type { Db } from './db';
import { NotImplementedError } from './errors';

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
	 * Lists all six categories in the CATEGORIES order, each with its sections and counts.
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
}

/** Makes the item service on a database. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function createItemService(db: Db): ItemService {
	const stub = (name: string) => () => Promise.reject(new NotImplementedError(`items.${name}`));
	return {
		search: stub('search'),
		count: stub('count'),
		get: stub('get'),
		getMany: stub('getMany'),
		create: stub('create'),
		update: stub('update'),
		archive: stub('archive'),
		unarchive: stub('unarchive'),
		listSections: stub('listSections'),
		listTags: stub('listTags'),
		listColors: stub('listColors')
	};
}
