// The data of the app shell: the page meta that every screen gives, and the sidebar entries.
// Plain functions, client and server. The shell components are in src/lib/components/shell/.

import { CLOSET_PATH, closetUrl, parseClosetState } from '../closet/filters';
import type { Location } from '../shared/locations';
import { CATEGORIES, CATEGORY_LABELS, type Category, type CategorySections } from '../shared/types';

/** One step of the breadcrumb in the header. The last crumb is the page and has no href. */
export interface Crumb {
	label: string;
	href?: string;
}

/**
 * What every screen in the app shell returns from its `load`, next to its own data.
 * The shell shows `crumbs` in the header and puts `title` in the browser tab.
 */
export interface PageMeta {
	title: string;
	crumbs: Crumb[];
}

/**
 * The crumb that the back link of the header goes to on a phone: the nearest crumb with an
 * address before the last one. Null on a top-level screen.
 */
export function backCrumb(crumbs: readonly Crumb[]): (Crumb & { href: string }) | null {
	for (let i = crumbs.length - 2; i >= 0; i--) {
		const crumb = crumbs[i];
		if (crumb.href) return { label: crumb.label, href: crumb.href };
	}
	return null;
}

export const HOME_PATH = '/';
export const ADD_PATH = '/add';
export const SETTINGS_PATH = '/settings';
export const PROFILE_PATH = '/profile';
export const LAUNDRY_PATH = '/laundry';

/** The address of the item screen. */
export const itemUrl = (id: string) => `/items/${id}`;

/** The address of quick add, with the first choices of the form. */
export function addUrl(
	defaults: { category?: Category | null; section?: string | null; location?: string | null } = {}
) {
	const params = new URLSearchParams();
	if (defaults.category) params.set('category', defaults.category);
	if (defaults.section) params.set('section', defaults.section);
	if (defaults.location) params.set('location', defaults.location);
	const query = params.toString();
	return query ? `${ADD_PATH}?${query}` : ADD_PATH;
}

/**
 * The add link for the current address. On a closet address it carries the category and the
 * section, so the new item lands where the owner is looking. It carries the location too when
 * the closet shows exactly one.
 */
export function addUrlFor(url: { pathname: string; searchParams: { toString(): string } }): string {
	if (url.pathname !== CLOSET_PATH) return addUrl();
	const params = new URLSearchParams(url.searchParams.toString());
	const state = parseClosetState(params);
	return addUrl({
		category: state.category,
		section: state.category ? state.section : null,
		location: onlyLocation(params)
	});
}

/** The one location id of a closet address, or null when it names none or more than one. */
export function onlyLocation(params: URLSearchParams): string | null {
	const ids = [...new Set(params.getAll('location').filter((id) => id.trim() !== ''))];
	return ids.length === 1 ? ids[0] : null;
}

/** The closet, showing one location. */
export const locationClosetUrl = (id: string) =>
	`${CLOSET_PATH}?${new URLSearchParams({ location: id })}`;

/** The count of items in each category of one location. A category with no items can be absent. */
export type CategoryCounts = Partial<Record<Category, number>>;

/** One category under a closet in the sidebar. */
export interface NavCategory {
	category: Category;
	label: string;
	/** Count of items that are not archived. */
	count: number;
	href: string;
}

/** One closet in the sidebar: a location, with its categories under it. */
export interface NavCloset {
	/** The id of the location. */
	id: string;
	name: string;
	/** Count of items that are not archived. */
	count: number;
	href: string;
	/** In the CATEGORIES order. A user with two or more closets sees only the ones with items. */
	categories: NavCategory[];
	isDefault: boolean;
	/** True on the current location of a user with two or more closets: "You are here". */
	isHere: boolean;
}

/**
 * The count of each category in each location, by location id. `sections` is the result of
 * ItemService.listSections and `count` is ItemService.count. A user with one location needs no
 * query: every item is there. With more, it asks only for the categories that have items.
 */
export async function closetCounts(
	locations: readonly Pick<Location, 'id' | 'itemCount'>[],
	sections: readonly Pick<CategorySections, 'category' | 'count'>[],
	count: (filters: { locationId: string; category: Category }) => Promise<number>
): Promise<Record<string, CategoryCounts>> {
	if (locations.length === 1) {
		const all = Object.fromEntries(sections.map((entry) => [entry.category, entry.count]));
		return { [locations[0].id]: all };
	}
	const used = sections.filter((entry) => entry.count > 0).map((entry) => entry.category);
	const lists = await Promise.all(
		locations.map(async ({ id, itemCount }): Promise<[string, CategoryCounts]> => {
			if (itemCount === 0) return [id, {}];
			const counts = await Promise.all(used.map((category) => count({ locationId: id, category })));
			return [id, Object.fromEntries(used.map((category, i) => [category, counts[i]]))];
		})
	);
	return Object.fromEntries(lists);
}

/**
 * The closets of the sidebar: one per live location, in the order of the locations.
 * A user with one location gets the plain closet addresses and every category. A user with two
 * or more gets addresses that name the location, and only the categories that have items.
 */
export function closetNav(
	locations: readonly Location[],
	counts: Readonly<Record<string, CategoryCounts>>,
	currentLocationId: string | null = null
): NavCloset[] {
	const many = locations.length > 1;
	return locations.map((entry) => {
		const location = many ? [entry.id] : [];
		const own = counts[entry.id] ?? {};
		const categories = CATEGORIES.map((category) => ({
			category,
			label: CATEGORY_LABELS[category],
			count: own[category] ?? 0,
			href: closetUrl({ category, location })
		}));
		return {
			id: entry.id,
			name: entry.name,
			count: entry.itemCount ?? categories.reduce((sum, { count }) => sum + count, 0),
			href: closetUrl({ location }),
			categories: many ? categories.filter(({ count }) => count > 0) : categories,
			isDefault: entry.isDefault,
			isHere: many && entry.id === currentLocationId
		};
	});
}

/** The sidebar entry that the address belongs to. */
export type NavSection = 'overview' | 'closet' | 'laundry' | 'add' | 'profile' | 'settings' | null;

/** Finds the sidebar entry of an address. An item belongs to Closet. */
export function navSection(pathname: string): NavSection {
	if (pathname === HOME_PATH) return 'overview';
	if (pathname === CLOSET_PATH || pathname.startsWith('/items/')) return 'closet';
	if (pathname === LAUNDRY_PATH) return 'laundry';
	if (pathname === ADD_PATH) return 'add';
	if (pathname === PROFILE_PATH) return 'profile';
	if (pathname === SETTINGS_PATH) return 'settings';
	return null;
}

/** What the sidebar marks as active for an address. */
export interface NavState {
	section: NavSection;
	/** The closet that the screen shows, or null: another screen, or the closet of every location. */
	closetId: string | null;
	/** The category of the closet address, or null. Only with a closet. */
	category: Category | null;
}

/**
 * Finds what an address shows. With one closet, every closet address and every item belong to
 * it. With two or more, a closet address belongs to a closet only when it names exactly that
 * one location, and an item belongs to the closet of `itemLocationId`, the location of the item
 * on the screen.
 */
export function navState(
	closets: readonly Pick<NavCloset, 'id'>[],
	url: { pathname: string; searchParams: { toString(): string } },
	itemLocationId: string | null = null
): NavState {
	const section = navSection(url.pathname);
	if (section !== 'closet') return { section, closetId: null, category: null };
	const onCloset = url.pathname === CLOSET_PATH;
	const params = new URLSearchParams(onCloset ? url.searchParams.toString() : '');
	const wanted =
		closets.length === 1 ? closets[0].id : onCloset ? onlyLocation(params) : itemLocationId;
	const closetId = closets.find((closet) => closet.id === wanted)?.id ?? null;
	return { section, closetId, category: closetId ? parseClosetState(params).category : null };
}

/**
 * The closet that is open in the sidebar, or null. It is the closet that the screen shows. On a
 * screen that shows none, it is the closet where the owner is, else the default one.
 */
export function openClosetId(
	closets: readonly Pick<NavCloset, 'id' | 'isHere' | 'isDefault'>[],
	state: Pick<NavState, 'closetId'>
): string | null {
	const fallback =
		closets.find((closet) => closet.isHere) ?? closets.find((closet) => closet.isDefault);
	return state.closetId ?? fallback?.id ?? closets[0]?.id ?? null;
}

/**
 * True when the row of the closet itself is the active one: the screen shows this closet with no
 * category, or with a category that the closet does not list.
 */
export function closetIsActive(
	closet: Pick<NavCloset, 'id' | 'categories'>,
	state: Pick<NavState, 'closetId' | 'category'>
): boolean {
	if (state.closetId !== closet.id) return false;
	return !closet.categories.some((entry) => entry.category === state.category);
}

/** The category of the closet that is active, or null. */
export function activeCategory(
	closet: Pick<NavCloset, 'id'>,
	state: Pick<NavState, 'closetId' | 'category'>
): Category | null {
	return state.closetId === closet.id ? state.category : null;
}

/** The toast after "I'm here" or "I'm not here" on a closet. */
export const hereToast = (name: string, here: boolean) =>
	here ? `You are at ${name}` : `You are not at ${name}`;

/** Up to two capital letters for the avatar of a user. */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const letters = words.length > 1 ? [words[0][0], words[words.length - 1][0]] : [words[0]?.[0]];
	return letters.join('').toUpperCase() || '?';
}
