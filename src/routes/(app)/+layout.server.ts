// The data of the app shell: the owner, the categories with their counts, and the state of the
// sidebar from its cookie.

import { SIDEBAR_COOKIE_NAME } from '#lib/components/ui/sidebar/constants.ts';
import { servicesOf } from '#lib/server/services.ts';
import { closetNav, totalCount } from '#lib/shell/nav.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ cookies, depends, locals }) => {
	// A screen that changes the counts calls invalidate('app:counts'). Form actions do it for free.
	depends('app:counts');
	const categories = await servicesOf(locals.user).items.listSections();
	return {
		nav: { categories: closetNav(categories), total: totalCount(categories) },
		sidebarOpen: cookies.get(SIDEBAR_COOKIE_NAME) !== 'false'
	};
};
