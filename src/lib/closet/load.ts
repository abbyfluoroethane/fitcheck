// The load logic of the closet screen. It takes the services and the URL, so a test needs no
// SvelteKit event.

import type { Services } from '../server/services';
import type { Location } from '../shared/locations';
import type { Category, CategorySections, Item, TagCount } from '../shared/types';
import {
	fitStatusFilter,
	groupBySection,
	parseClosetState,
	type ClosetState,
	type SectionGroup
} from './filters';
import { scanItems } from './scan';

export const CLOSET_LIMIT = 500;

export interface ClosetData {
	state: ClosetState;
	/** The sections of every category, with counts. */
	categories: CategorySections[];
	/** The sections of the selected category, with counts. Empty when no category is set. */
	sections: CategorySections['sections'];
	colors: string[];
	tags: TagCount[];
	/** The locations of the user that are not archived, in order, with item counts. */
	locations: Location[];
	/**
	 * Count of the dirty items in the filtered location, for "Laundry done". 0 unless exactly one
	 * location is filtered.
	 */
	dirtyCount: number;
	items: Item[];
	/** The items in groups, one group per category and section. */
	groups: SectionGroup[];
	/** True when more items match than the list shows. */
	truncated: boolean;
	/** Count of the archived items that match the other filters, shown or not. */
	archivedCount: number;
	/**
	 * Count of the outgrown items that the default view hides and that match the other filters.
	 * 0 when they show, or when a fit status filter is set.
	 */
	outgrownCount: number;
}

export async function loadCloset(services: Services, url: URL): Promise<ClosetData> {
	const parsed = parseClosetState(url.searchParams);
	const locations = await services.locations.list();
	// An id that is not a live location of the user drops, the same as any bad URL value.
	const state = {
		...parsed,
		location: parsed.location.filter((id) => locations.some((entry) => entry.id === id))
	};
	const filters = {
		text: state.q ?? undefined,
		category: state.category ?? undefined,
		section: state.section ?? undefined,
		color: state.color ?? undefined,
		sizeSystem: state.sizeSystem ?? undefined,
		size: state.size ?? undefined,
		tag: state.tag ?? undefined,
		status: state.status ?? undefined,
		...state.style,
		fitStatus: fitStatusFilter(state),
		locationId: state.location.length > 0 ? state.location : undefined,
		wear: state.wear.length > 0 ? state.wear : undefined,
		includeArchived: state.archived
	};
	const hidesOutgrown = state.fitStatus.length === 0 && !state.outgrown;
	// Ask for one item more than the limit, to know when the list is cut.
	const found = state.noPhoto
		? scanItems(services.items, filters, (item) => item.primaryPhotoId === null, CLOSET_LIMIT + 1)
		: services.items
				.search({ ...filters, limit: CLOSET_LIMIT, offset: 0 })
				.then(async (page) =>
					page.length < CLOSET_LIMIT
						? page
						: [
								...page,
								...(await services.items.search({ ...filters, limit: 1, offset: CLOSET_LIMIT }))
							]
				);
	const isArchived = (item: Item) => item.archivedAt !== null;
	// The archived items that match, for the "Show archived" link. With archived shown, the list
	// has them already, unless it is cut.
	const archived = scanItems(
		services.items,
		{ ...filters, includeArchived: true },
		(item) => isArchived(item) && (!state.noPhoto || item.primaryPhotoId === null)
	);
	const outgrown = hidesOutgrown
		? state.noPhoto
			? scanItems(
					services.items,
					{ ...filters, fitStatus: 'outgrown' },
					(item) => item.primaryPhotoId === null
				).then((list) => list.length)
			: services.items.count({ ...filters, fitStatus: 'outgrown' })
		: Promise.resolve(0);
	const dirty =
		state.location.length === 1
			? services.items.count({ locationId: state.location[0], wear: 'dirty' })
			: Promise.resolve(0);
	const [categories, tags, colors, all, archivedItems, outgrownCount, dirtyCount] =
		await Promise.all([
			services.items.listSections(),
			services.items.listTags(),
			services.items.listColors(),
			found,
			archived,
			outgrown,
			dirty
		]);
	const items = all.slice(0, CLOSET_LIMIT);
	const sections = categories.find((c) => c.category === state.category)?.sections ?? [];
	const order: Partial<Record<Category, string[]>> = {};
	for (const group of categories) order[group.category] = group.sections.map((s) => s.section);
	return {
		state,
		categories,
		sections,
		colors,
		tags,
		locations,
		dirtyCount,
		items,
		groups: groupBySection(items, order),
		truncated: all.length > CLOSET_LIMIT,
		archivedCount: archivedItems.length,
		outgrownCount
	};
}
