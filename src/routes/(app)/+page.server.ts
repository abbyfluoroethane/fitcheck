// The overview screen: category counts, items that need attention and items added last.

import { getServices } from '#lib/server/services.ts';
import { loadOverview } from '#lib/overview/load.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const data = await loadOverview(getServices());
	const meta: PageMeta = { title: 'Overview', crumbs: [{ label: 'Overview' }] };
	return { ...meta, ...data };
};
