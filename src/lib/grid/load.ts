// The load logic of the grid screen. It takes the services and the URL, so a test needs no
// SvelteKit event.

import type { Services } from '../server/services';
import type { CategorySections, Item, TagCount } from '../shared/types';
import { groupBySection, parseGridState, type GridState, type SectionGroup } from './filters';

export const GRID_LIMIT = 500;

export interface GridData {
	state: GridState;
	/** The sections of every category, for the pivot counts. */
	categories: CategorySections[];
	/** The sections of the selected category, with counts. */
	sections: CategorySections['sections'];
	colors: string[];
	tags: TagCount[];
	items: Item[];
	/** Sections with their items. One group per section, or one group when a section is set. */
	groups: SectionGroup[];
	/** True when the result hit the limit. */
	truncated: boolean;
}

export async function loadGrid(services: Services, url: URL): Promise<GridData> {
	const state = parseGridState(url.searchParams);
	const [categories, tags, colors, items] = await Promise.all([
		services.items.listSections(),
		services.items.listTags(),
		services.items.listColors(),
		services.items.search({
			category: state.category,
			section: state.section ?? undefined,
			color: state.color ?? undefined,
			tag: state.tag ?? undefined,
			status: state.status ?? undefined,
			includeArchived: state.archived,
			limit: GRID_LIMIT
		})
	]);
	const sections = categories.find((c) => c.category === state.category)?.sections ?? [];
	return {
		state,
		categories,
		sections,
		colors,
		tags,
		items,
		groups: groupBySection(
			items,
			sections.map((s) => s.section)
		),
		truncated: items.length >= GRID_LIMIT
	};
}
