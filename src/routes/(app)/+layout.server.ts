// The data of the app shell: the closets of the sidebar (one per location, with the count of
// each category), the count of dirty items, the locations and the current location for the
// screens, and the state of the sidebar from its cookie.

import { SIDEBAR_COOKIE_NAME } from '#lib/components/ui/sidebar/constants.ts';
import { servicesOf } from '#lib/server/services.ts';
import { closetCounts, closetNav } from '#lib/shell/nav.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ cookies, depends, locals }) => {
	// A screen that changes the counts calls invalidate('app:counts'). Form actions do it for free.
	depends('app:counts');
	const { items, locations, profile } = servicesOf(locals.user);
	const [sections, live, current, dirty] = await Promise.all([
		items.listSections(),
		locations.list(),
		profile.get(),
		items.count({ wear: ['dirty'] })
	]);
	const counts = await closetCounts(live, sections, (filters) => items.count(filters));
	const currentLocationId = live.some((entry) => entry.id === current.currentLocationId)
		? current.currentLocationId
		: null;
	return {
		nav: { closets: closetNav(live, counts, currentLocationId), dirty },
		/** The live locations in their order, with item counts. Screens read them from here. */
		locations: live,
		currentLocationId,
		sidebarOpen: cookies.get(SIDEBAR_COOKIE_NAME) !== 'false'
	};
};
