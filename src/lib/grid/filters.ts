// The grid state lives in the URL: /?category=&section=&color=&tag=&status=&archived=1
// These plain functions map the URL to a state and back.

import { CATEGORIES, STATUSES, type Category, type Item, type Status } from '../shared/types';

export interface GridState {
	category: Category;
	section: string | null;
	color: string | null;
	tag: string | null;
	status: Status | null;
	archived: boolean;
}

export const DEFAULT_CATEGORY: Category = CATEGORIES[0];

const text = (params: URLSearchParams, name: string, max: number): string | null => {
	const value = params.get(name)?.trim();
	return value ? value.slice(0, max) : null;
};

/** Reads the grid state from the URL. A missing or bad value falls back to its default. */
export function parseGridState(params: URLSearchParams): GridState {
	const category = params.get('category');
	const status = params.get('status');
	return {
		category: CATEGORIES.find((name) => name === category) ?? DEFAULT_CATEGORY,
		section: text(params, 'section', 80),
		color: text(params, 'color', 60),
		tag: text(params, 'tag', 40)?.toLowerCase() ?? null,
		status: STATUSES.find((name) => name === status) ?? null,
		archived: params.get('archived') === '1'
	};
}

/** Makes the grid URL of a state. It leaves out each default value. */
export function gridUrl(state: Partial<GridState> & { category: Category }): string {
	const params = new URLSearchParams();
	if (state.category !== DEFAULT_CATEGORY) params.set('category', state.category);
	if (state.section) params.set('section', state.section);
	if (state.color) params.set('color', state.color);
	if (state.tag) params.set('tag', state.tag);
	if (state.status) params.set('status', state.status);
	if (state.archived) params.set('archived', '1');
	const query = params.toString();
	return query ? `/?${query}` : '/';
}

/** The state with the filters removed. The category stays. */
export function clearFilters(state: GridState): GridState {
	return {
		category: state.category,
		section: null,
		color: null,
		tag: null,
		status: null,
		archived: false
	};
}

/** The count of filters that are set. The category is not a filter. */
export function activeFilterCount(state: GridState): number {
	return [state.section, state.color, state.tag, state.status, state.archived].filter(Boolean)
		.length;
}

export interface SectionGroup {
	section: string;
	items: Item[];
}

/**
 * Groups items by section. The groups follow `sectionOrder` (the order of listSections).
 * A section that is not in the order comes after, A to Z. The match ignores case.
 */
export function groupBySection(items: Item[], sectionOrder: readonly string[]): SectionGroup[] {
	const groups = new Map<string, SectionGroup>();
	const order = new Map(sectionOrder.map((name, index) => [name.toLowerCase(), index]));
	for (const item of items) {
		const key = item.section.toLowerCase();
		const group = groups.get(key);
		if (group) group.items.push(item);
		else groups.set(key, { section: item.section, items: [item] });
	}
	const rank = (key: string) => order.get(key) ?? Number.POSITIVE_INFINITY;
	return [...groups.entries()]
		.sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
		.map(([, group]) => group);
}
