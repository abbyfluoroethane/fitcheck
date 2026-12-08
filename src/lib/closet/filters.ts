// The closet state lives in the URL:
// /closet?category=&section=&color=&tag=&status=&q=&archived=1
// These plain functions map the URL to a state and back. Client and server.

import { CATEGORIES, STATUSES, type Category, type Item, type Status } from '../shared/types';

export interface ClosetState {
	/** Null shows all categories. */
	category: Category | null;
	section: string | null;
	color: string | null;
	tag: string | null;
	status: Status | null;
	/** Search text. Matches the fields that ItemService.search matches. */
	q: string | null;
	archived: boolean;
}

export const CLOSET_PATH = '/closet';

const text = (params: URLSearchParams, name: string, max: number): string | null => {
	const value = params.get(name)?.trim();
	return value ? value.slice(0, max) : null;
};

/** Reads the closet state from the URL. A missing or bad value falls back to its default. */
export function parseClosetState(params: URLSearchParams): ClosetState {
	const category = params.get('category');
	const status = params.get('status');
	return {
		category: CATEGORIES.find((name) => name === category) ?? null,
		section: text(params, 'section', 80),
		color: text(params, 'color', 60),
		tag: text(params, 'tag', 40)?.toLowerCase() ?? null,
		status: STATUSES.find((name) => name === status) ?? null,
		q: text(params, 'q', 200),
		archived: params.get('archived') === '1'
	};
}

/** Makes the closet URL of a state. It leaves out each default value. */
export function closetUrl(state: Partial<ClosetState> = {}): string {
	const params = new URLSearchParams();
	if (state.category) params.set('category', state.category);
	if (state.section) params.set('section', state.section);
	if (state.color) params.set('color', state.color);
	if (state.tag) params.set('tag', state.tag);
	if (state.status) params.set('status', state.status);
	if (state.q) params.set('q', state.q);
	if (state.archived) params.set('archived', '1');
	const query = params.toString();
	return query ? `${CLOSET_PATH}?${query}` : CLOSET_PATH;
}

/** The state with the filters and the search text removed. The category stays. */
export function clearFilters(state: ClosetState): ClosetState {
	return {
		category: state.category,
		section: null,
		color: null,
		tag: null,
		status: null,
		q: null,
		archived: false
	};
}

/** The count of filters that are set. The category and the search text are not filters. */
export function activeFilterCount(state: ClosetState): number {
	return [state.section, state.color, state.tag, state.status, state.archived].filter(Boolean)
		.length;
}

export interface SectionGroup {
	category: Category;
	section: string;
	items: Item[];
}

/**
 * Groups items by category and section. The categories follow the CATEGORIES order. In a
 * category, the groups follow `sectionOrder` (the order of listSections). A section that is not
 * in the order comes after, A to Z. The match ignores case.
 */
export function groupBySection(
	items: Item[],
	sectionOrder: Partial<Record<Category, readonly string[]>>
): SectionGroup[] {
	const groups = new Map<string, SectionGroup>();
	for (const item of items) {
		const key = `${item.category}\n${item.section.toLowerCase()}`;
		const group = groups.get(key);
		if (group) group.items.push(item);
		else groups.set(key, { category: item.category, section: item.section, items: [item] });
	}
	const rank = (group: SectionGroup) => {
		const order = sectionOrder[group.category] ?? [];
		const index = order.findIndex((name) => name.toLowerCase() === group.section.toLowerCase());
		return index === -1 ? Number.POSITIVE_INFINITY : index;
	};
	return [...groups.values()].sort(
		(a, b) =>
			CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
			rank(a) - rank(b) ||
			a.section.toLowerCase().localeCompare(b.section.toLowerCase())
	);
}
