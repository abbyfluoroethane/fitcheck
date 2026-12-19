// The data of the app shell: the page meta that every screen gives, and the sidebar entries.
// Plain functions, client and server. The shell components are in src/lib/components/shell/.

import { CLOSET_PATH, closetUrl, parseClosetState } from '../closet/filters';
import type { Category, CategorySections } from '../shared/types';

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

/** The address of the item screen. */
export const itemUrl = (id: string) => `/items/${id}`;

/** The address of quick add, with the first choices of the form. */
export function addUrl(defaults: { category?: Category | null; section?: string | null } = {}) {
	const params = new URLSearchParams();
	if (defaults.category) params.set('category', defaults.category);
	if (defaults.section) params.set('section', defaults.section);
	const query = params.toString();
	return query ? `${ADD_PATH}?${query}` : ADD_PATH;
}

/**
 * The add link for the current address. On a closet address it carries the category and the
 * section, so the new item lands where the owner is looking.
 */
export function addUrlFor(url: { pathname: string; searchParams: { toString(): string } }): string {
	if (url.pathname !== CLOSET_PATH) return addUrl();
	const state = parseClosetState(new URLSearchParams(url.searchParams.toString()));
	return addUrl({ category: state.category, section: state.category ? state.section : null });
}

/** One category under Closet in the sidebar. */
export interface NavCategory {
	category: Category;
	label: string;
	/** Count of items that are not archived. */
	count: number;
	href: string;
}

/** The categories under Closet, from ItemService.listSections. */
export function closetNav(categories: readonly CategorySections[]): NavCategory[] {
	return categories.map(({ category, label, count }) => ({
		category,
		label,
		count,
		href: closetUrl({ category })
	}));
}

/** The count of all items that are not archived. */
export const totalCount = (categories: readonly CategorySections[]) =>
	categories.reduce((sum, { count }) => sum + count, 0);

/** The sidebar entry that the address belongs to. */
export type NavSection = 'overview' | 'closet' | 'add' | 'profile' | 'settings' | null;

/** Finds the sidebar entry of an address. An item belongs to Closet. */
export function navSection(pathname: string): NavSection {
	if (pathname === HOME_PATH) return 'overview';
	if (pathname === '/closet' || pathname.startsWith('/items/')) return 'closet';
	if (pathname === ADD_PATH) return 'add';
	if (pathname === PROFILE_PATH) return 'profile';
	if (pathname === SETTINGS_PATH) return 'settings';
	return null;
}

/** Up to two capital letters for the avatar of a user. */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const letters = words.length > 1 ? [words[0][0], words[words.length - 1][0]] : [words[0]?.[0]];
	return letters.join('').toUpperCase() || '?';
}
