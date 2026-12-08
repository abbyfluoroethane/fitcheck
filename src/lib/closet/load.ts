// The load logic of the closet screen. It takes the services and the URL, so a test needs no
// SvelteKit event.

import type { Services } from '../server/services';
import type { Category, CategorySections, Item, TagCount } from '../shared/types';
import { groupBySection, parseClosetState, type ClosetState, type SectionGroup } from './filters';

export const CLOSET_LIMIT = 500;

export interface ClosetData {
	state: ClosetState;
	/** The sections of every category, with counts. */
	categories: CategorySections[];
	/** The sections of the selected category, with counts. Empty when no category is set. */
	sections: CategorySections['sections'];
	colors: string[];
	tags: TagCount[];
	items: Item[];
	/** The items in groups, one group per category and section. */
	groups: SectionGroup[];
	/** True when the result hit the limit. */
	truncated: boolean;
}

export async function loadCloset(services: Services, url: URL): Promise<ClosetData> {
	const state = parseClosetState(url.searchParams);
	const [categories, tags, colors, items] = await Promise.all([
		services.items.listSections(),
		services.items.listTags(),
		services.items.listColors(),
		services.items.search({
			text: state.q ?? undefined,
			category: state.category ?? undefined,
			section: state.section ?? undefined,
			color: state.color ?? undefined,
			tag: state.tag ?? undefined,
			status: state.status ?? undefined,
			includeArchived: state.archived,
			limit: CLOSET_LIMIT
		})
	]);
	const sections = categories.find((c) => c.category === state.category)?.sections ?? [];
	const order: Partial<Record<Category, string[]>> = {};
	for (const group of categories) order[group.category] = group.sections.map((s) => s.section);
	return {
		state,
		categories,
		sections,
		colors,
		tags,
		items,
		groups: groupBySection(items, order),
		truncated: items.length >= CLOSET_LIMIT
	};
}
