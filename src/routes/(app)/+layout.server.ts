// The data of the app shell: the owner, the categories with their counts, the locations with
// their counts and the current location, and the state of the sidebar from its cookie.

import { SIDEBAR_COOKIE_NAME } from '#lib/components/ui/sidebar/constants.ts';
import { servicesOf } from '#lib/server/services.ts';
import { closetNav, totalCount } from '#lib/shell/nav.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ cookies, depends, locals }) => {
	// A screen that changes the counts calls invalidate('app:counts'). Form actions do it for free.
	depends('app:counts');
	const { items, locations, profile } = servicesOf(locals.user);
	const [categories, live, current] = await Promise.all([
		items.listSections(),
		locations.list(),
		profile.get()
	]);
	const currentLocationId = live.some((entry) => entry.id === current.currentLocationId)
		? current.currentLocationId
		: null;
	return {
		nav: { categories: closetNav(categories), total: totalCount(categories) },
		/** The live locations in their order, with item counts. Screens read them from here. */
		locations: live,
		currentLocationId,
		sidebarOpen: cookies.get(SIDEBAR_COOKIE_NAME) !== 'false'
	};
};
