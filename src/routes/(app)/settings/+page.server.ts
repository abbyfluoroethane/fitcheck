// The settings screen. Work package D owns this file.

import type { PageMeta } from '#lib/shell/nav.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const meta: PageMeta = { title: 'Settings', crumbs: [{ label: 'Settings' }] };
	return { ...meta };
};
