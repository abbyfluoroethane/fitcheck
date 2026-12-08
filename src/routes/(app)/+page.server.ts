// The overview screen. Work package A owns this file.

import type { PageMeta } from '#lib/shell/nav.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const meta: PageMeta = { title: 'Overview', crumbs: [{ label: 'Overview' }] };
	return { ...meta };
};
