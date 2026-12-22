// The closet state lives in the URL:
// /closet?category=&section=&color=&sizeSystem=&size=&tag=&status=&photo=none&q=&archived=1
// The location filter is one parameter per value: location=<id>&location=<id>. With no location
// the closet shows every location. wear=dirty shows only the dirty items.
// Each style filter is one parameter per value, with the field name: cut=straight&cut=wide_leg.
// The fit status filter is the same: fitStatus=snug&fitStatus=fits. With no fit status filter
// the closet hides the outgrown items (too small, too big). outgrown=1 shows them.
// These plain functions map the URL to a state and back. Client and server.

import { colorLabel } from '../shared/colors';
import {
	FIT_STATUS_LABELS,
	FIT_STATUSES,
	findFitStatus,
	type FitStatus
} from '../shared/fit-status';
import {
	SIZE_SYSTEM_LABELS,
	formatSize,
	isSizeSystem,
	sizeValues,
	type SizeSystem
} from '../shared/sizes';
import {
	ALL_OPTIONS,
	findOption,
	LIST_FIELDS,
	STYLE_FIELD_LABELS,
	styleFieldsFor,
	styleLabel,
	type ListField
} from '../shared/styles';
import {
	CATEGORIES,
	CATEGORY_LABELS,
	STATUSES,
	STATUS_LABELS,
	type Category,
	type Item,
	type Status
} from '../shared/types';
import { findWear } from '../shared/wear';
import type { Location } from '../shared/locations';

export interface ClosetState {
	/** Null shows all categories. */
	category: Category | null;
	section: string | null;
	color: string | null;
	/** Only sizes of this system. */
	sizeSystem: SizeSystem | null;
	/** One size of `sizeSystem`. Only with a system that has a list (sizeValues). */
	size: string | null;
	tag: string | null;
	status: Status | null;
	/**
	 * Style filters: for each list field, the keys to match (any of them). Only the fields of
	 * styleFilterFields, each with at least one key, in list order.
	 */
	style: StyleFilter;
	/** Fit status filter: the values to match (any of them), in list order. Empty: no filter. */
	fitStatus: FitStatus[];
	/**
	 * True shows the outgrown items too. With no fit status filter, the closet hides them by
	 * default. The URL has outgrown=1.
	 */
	outgrown: boolean;
	/** Location ids to match (any of them), in URL order. Empty: every location. */
	location: string[];
	/** True shows only the dirty items. The URL has wear=dirty. */
	dirty: boolean;
	/** True shows only items with no photo. The URL has photo=none. */
	noPhoto: boolean;
	/** Search text. Matches the fields that ItemService.search matches. */
	q: string | null;
	archived: boolean;
}

export type StyleFilter = Partial<Record<ListField, string[]>>;

export const CLOSET_PATH = '/closet';

/**
 * The list fields that the closet can filter by for a category and section: the list fields of
 * styleFieldsFor. With no category, only fit.
 */
export function styleFilterFields(category: Category | null, section: string | null): ListField[] {
	if (!category) return ['fit'];
	return styleFieldsFor(category, section ?? '').flatMap((spec) =>
		spec.kind === 'list' ? [spec.field] : []
	);
}

/**
 * Keeps only the fields that the category and section offer, and only known keys, once each,
 * in list order. Drops a field with no keys.
 */
export function scopeStyle(
	style: StyleFilter | undefined,
	category: Category | null,
	section: string | null
): StyleFilter {
	const out: StyleFilter = {};
	if (!style) return out;
	for (const field of styleFilterFields(category, section)) {
		const wanted = style[field];
		if (!wanted?.length) continue;
		const keys = ALL_OPTIONS[field]
			.map((option) => option.value)
			.filter((value) => wanted.includes(value));
		if (keys.length > 0) out[field] = keys;
	}
	return out;
}

/** The style filter with the keys of one field set. No keys removes the field. */
export function withStyle(state: ClosetState, field: ListField, keys: string[]): ClosetState {
	const style: StyleFilter = { ...state.style, [field]: keys };
	if (keys.length === 0) delete style[field];
	return { ...state, style };
}

const text = (params: URLSearchParams, name: string, max: number): string | null => {
	const value = params.get(name)?.trim();
	return value ? value.slice(0, max) : null;
};

/** Reads the closet state from the URL. A missing or bad value falls back to its default. */
export function parseClosetState(params: URLSearchParams): ClosetState {
	const category = params.get('category');
	const status = params.get('status');
	const sizeSystem = params.get('sizeSystem');
	const system = isSizeSystem(sizeSystem) ? sizeSystem : null;
	const size = text(params, 'size', 40);
	const knownCategory = CATEGORIES.find((name) => name === category) ?? null;
	const section = text(params, 'section', 80);
	const style: StyleFilter = {};
	for (const field of LIST_FIELDS) {
		const keys = params.getAll(field).flatMap((value) => value.split(','));
		// An old spelling still works: fit=tight reads as fitted.
		if (keys.length > 0) {
			style[field] = keys.map((key) => findOption(field, key)?.value ?? key.trim().toLowerCase());
		}
	}
	return {
		category: knownCategory,
		section,
		color: text(params, 'color', 60),
		sizeSystem: system,
		size: system && size && sizeValues(system).includes(size) ? size : null,
		tag: text(params, 'tag', 40)?.toLowerCase() ?? null,
		status: STATUSES.find((name) => name === status) ?? null,
		style: scopeStyle(style, knownCategory, section),
		fitStatus: readFitStatus(params.getAll('fitStatus').flatMap((value) => value.split(','))),
		outgrown: params.get('outgrown') === '1',
		location: readLocations(params.getAll('location')),
		dirty: readDirty(params.getAll('wear').flatMap((value) => value.split(','))),
		noPhoto: params.get('photo') === 'none',
		q: text(params, 'q', 200),
		archived: params.get('archived') === '1'
	};
}

/** The most location ids that the URL keeps. */
const MAX_LOCATIONS = 100;

/** The location ids of a list: trimmed, not empty, once each, in list order. */
function readLocations(values: readonly string[]): string[] {
	const ids = values.map((value) => value.trim()).filter((id) => id && id.length <= 40);
	return [...new Set(ids)].slice(0, MAX_LOCATIONS);
}

/**
 * True when the `wear` values of a URL ask for the dirty items only. An old address still works:
 * "worn" reads as dirty, "clean" alone is no filter, and clean with dirty is every item.
 */
function readDirty(values: readonly string[]): boolean {
	const found = new Set(values.map(findWear));
	return found.has('dirty') && !found.has('clean');
}

/** The known fit status values of a list, once each, in list order. */
function readFitStatus(values: readonly string[]): FitStatus[] {
	const found = new Set(values.map(findFitStatus));
	return FIT_STATUSES.filter((value) => found.has(value));
}

/**
 * The fit status filter for the item service. The picked values when there are some. Else, unless
 * the outgrown items show, everything but outgrown: wearable and unknown.
 */
export function fitStatusFilter(state: ClosetState): string[] | undefined {
	if (state.fitStatus.length > 0) return state.fitStatus;
	return state.outgrown ? undefined : ['wearable', 'unknown'];
}

/** Makes the closet URL of a state. It leaves out each default value. */
export function closetUrl(state: Partial<ClosetState> = {}): string {
	const params = new URLSearchParams();
	if (state.category) params.set('category', state.category);
	if (state.section) params.set('section', state.section);
	if (state.color) params.set('color', state.color);
	if (state.sizeSystem) params.set('sizeSystem', state.sizeSystem);
	if (state.sizeSystem && state.size) params.set('size', state.size);
	if (state.tag) params.set('tag', state.tag);
	if (state.status) params.set('status', state.status);
	const style = scopeStyle(state.style, state.category ?? null, state.section ?? null);
	for (const field of LIST_FIELDS) for (const key of style[field] ?? []) params.append(field, key);
	for (const value of readFitStatus(state.fitStatus ?? [])) params.append('fitStatus', value);
	if (state.outgrown) params.set('outgrown', '1');
	for (const id of readLocations(state.location ?? [])) params.append('location', id);
	if (state.dirty) params.set('wear', 'dirty');
	if (state.noPhoto) params.set('photo', 'none');
	if (state.q) params.set('q', state.q);
	if (state.archived) params.set('archived', '1');
	const query = params.toString();
	return query ? `${CLOSET_PATH}?${query}` : CLOSET_PATH;
}

/**
 * The state with the filters, the search text and "Show archived" removed. The category stays.
 * The screen calls this "Clear all".
 */
export function clearFilters(state: ClosetState): ClosetState {
	return {
		category: state.category,
		section: null,
		color: null,
		sizeSystem: null,
		size: null,
		tag: null,
		status: null,
		style: {},
		fitStatus: [],
		outgrown: false,
		location: [],
		dirty: false,
		noPhoto: false,
		q: null,
		archived: false
	};
}

/** The count of filters that are set. The category and the search text are not filters. */
export function activeFilterCount(state: ClosetState): number {
	return activeFilters(state).length;
}

/** True when a filter or the search text is set. */
export const hasFilters = (state: ClosetState) => state.q !== null || activeFilterCount(state) > 0;

export interface ActiveFilter {
	key:
		| 'section'
		| 'color'
		| 'size'
		| ListField
		| 'fitStatus'
		| 'outgrown'
		| 'location'
		| 'dirty'
		| 'tag'
		| 'status'
		| 'noPhoto'
		| 'archived';
	label: string;
	/** The state with this one filter removed. */
	without: ClosetState;
}

/** The names of the locations by id, for labels. A location that is not in the list is "Unknown". */
export type LocationNames = readonly Pick<Location, 'id' | 'name'>[];

/** "Dresser", or "Dresser, Storage bin" for the ids of a location filter. */
export function locationFilterLabel(ids: readonly string[], locations: LocationNames = []): string {
	return ids.map((id) => locations.find((entry) => entry.id === id)?.name ?? 'Unknown').join(', ');
}

/**
 * The filters that are set, each with a label and the state without it. `locations` gives the
 * names for the location filter.
 */
export function activeFilters(state: ClosetState, locations: LocationNames = []): ActiveFilter[] {
	const out: ActiveFilter[] = [];
	if (state.location.length > 0)
		out.push({
			key: 'location',
			label: `Location: ${locationFilterLabel(state.location, locations)}`,
			without: { ...state, location: [] }
		});
	if (state.section)
		out.push({ key: 'section', label: state.section, without: { ...state, section: null } });
	if (state.color)
		out.push({
			key: 'color',
			label: `Color: ${colorLabel(state.color)}`,
			without: { ...state, color: null }
		});
	if (state.sizeSystem)
		out.push({
			key: 'size',
			label: state.size
				? `Size: ${formatSize({ sizeSystem: state.sizeSystem, size: state.size, sizeWidth: null }, 'short')}`
				: `Size: ${SIZE_SYSTEM_LABELS[state.sizeSystem]}`,
			without: { ...state, sizeSystem: null, size: null }
		});
	for (const field of LIST_FIELDS) {
		const keys = state.style[field];
		if (!keys?.length) continue;
		out.push({
			key: field,
			label: `${STYLE_FIELD_LABELS[field]}: ${keys.map((key) => styleLabel(field, key)).join(', ')}`,
			without: withStyle(state, field, [])
		});
	}
	if (state.fitStatus.length > 0)
		out.push({
			key: 'fitStatus',
			label: `Sizing: ${state.fitStatus.map((value) => FIT_STATUS_LABELS[value]).join(', ')}`,
			without: { ...state, fitStatus: [] }
		});
	if (state.dirty) out.push({ key: 'dirty', label: 'Dirty', without: { ...state, dirty: false } });
	if (state.tag)
		out.push({ key: 'tag', label: `Tag: ${state.tag}`, without: { ...state, tag: null } });
	if (state.status)
		out.push({
			key: 'status',
			label: `Status: ${STATUS_LABELS[state.status]}`,
			without: { ...state, status: null }
		});
	if (state.noPhoto)
		out.push({ key: 'noPhoto', label: 'No photo', without: { ...state, noPhoto: false } });
	if (state.outgrown && state.fitStatus.length === 0)
		out.push({ key: 'outgrown', label: 'Show outgrown', without: { ...state, outgrown: false } });
	if (state.archived)
		out.push({ key: 'archived', label: 'Show archived', without: { ...state, archived: false } });
	return out;
}

/**
 * The location that names the closet screen: the one filtered location of a user who has more
 * than one. Null with no location filter, with more than one, with an unknown id, and for a user
 * with one location, who keeps the plain "Closet".
 */
export function titleLocation<T extends Pick<Location, 'id' | 'name'>>(
	state: Pick<ClosetState, 'location'>,
	locations: readonly T[]
): T | null {
	if (state.location.length !== 1 || locations.length < 2) return null;
	return locations.find((entry) => entry.id === state.location[0]) ?? null;
}

/**
 * The title of the closet screen: the category, else the name of the one filtered location
 * (titleLocation), else "Closet".
 */
export function closetTitle(state: ClosetState, locations: LocationNames = []): string {
	if (state.category) return CATEGORY_LABELS[state.category];
	return titleLocation(state, locations)?.name ?? 'Closet';
}

/** One step of the breadcrumb. The same shape as Crumb in shell/nav. */
export interface ClosetCrumb {
	label: string;
	href?: string;
}

/**
 * The breadcrumb of the closet screen. The closet of one location (titleLocation) starts with
 * the name of the location, which links to that closet: "Cabin", or "Cabin > Tops". Else it is
 * "Closet", or "Closet > Tops".
 */
export function closetCrumbs(state: ClosetState, locations: LocationNames = []): ClosetCrumb[] {
	const place = titleLocation(state, locations);
	const root = place
		? { label: place.name, href: closetUrl({ location: [place.id] }) }
		: { label: 'Closet', href: CLOSET_PATH };
	if (!state.category) return [{ label: root.label }];
	return [root, { label: CATEGORY_LABELS[state.category] }];
}

/** "1 item", "12 items". */
export const itemCount = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

/**
 * The count line of a grid where the variants of one group show as one card: "11 items", or
 * "11 items · 9 styles" when some cards stand for more than one item.
 */
export function itemAndStyleCount(items: number, cards: number): string {
	if (cards >= items) return itemCount(items);
	return `${itemCount(items)} · ${cards} ${cards === 1 ? 'style' : 'styles'}`;
}

/**
 * The filters that the closet keeps behind "More filters": sizing, style, tag, dirty and no photo.
 */
export const MORE_FILTER_KEYS: readonly ActiveFilter['key'][] = [
	'dirty',
	'fitStatus',
	...LIST_FIELDS,
	'tag',
	'noPhoto'
];

/** The count of the filters behind "More filters" that are set. */
export const moreFilterCount = (state: ClosetState) =>
	activeFilters(state).filter((filter) => MORE_FILTER_KEYS.includes(filter.key)).length;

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

export interface CategoryGroup {
	category: Category;
	/** Count of the items in all sections of the category. */
	count: number;
	sections: SectionGroup[];
}

/** Puts section groups in one group per category. Keeps the order of the input. */
export function groupByCategory(groups: SectionGroup[]): CategoryGroup[] {
	const out: CategoryGroup[] = [];
	for (const group of groups) {
		let last = out.at(-1);
		if (last?.category !== group.category) {
			last = { category: group.category, count: 0, sections: [] };
			out.push(last);
		}
		last.count += group.items.length;
		last.sections.push(group);
	}
	return out;
}

/** How the closet shows its items. */
export type ClosetView = 'categories' | 'sections' | 'flat';

/**
 * With a section filter or search text, one flat grid. Else groups by section, and with all
 * categories also by category.
 */
export function closetView(state: ClosetState): ClosetView {
	if (state.section || state.q) return 'flat';
	return state.category ? 'sections' : 'categories';
}

/** Why the closet shows no items. Null when it shows items. */
export type ClosetEmpty = 'catalog' | 'category' | 'no-match';

/**
 * `hidden` is the count of the outgrown items that the default view hides. When only they are
 * left, the empty state is a no match, not an empty closet.
 */
export function closetEmpty(state: ClosetState, shown: number, hidden = 0): ClosetEmpty | null {
	if (shown > 0) return null;
	if (hasFilters(state) || hidden > 0) return 'no-match';
	return state.category ? 'category' : 'catalog';
}
