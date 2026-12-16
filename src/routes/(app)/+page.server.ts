// The overview screen: the items added last, the categories and the items that need attention.

import { servicesOf } from '#lib/server/services.ts';
import { loadOverview } from '#lib/overview/load.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const data = await loadOverview(servicesOf(locals.user));
	const meta: PageMeta = { title: 'Overview', crumbs: [{ label: 'Overview' }] };
	return { ...meta, ...data };
};
