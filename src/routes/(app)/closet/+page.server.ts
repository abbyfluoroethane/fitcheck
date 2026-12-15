// The closet screen: search, filters and the grid of items.

import { closetTitle, CLOSET_PATH } from '#lib/closet/filters.ts';
import { loadCloset } from '#lib/closet/load.ts';
import { servicesOf } from '#lib/server/services.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const data = await loadCloset(servicesOf(locals.user), url);
	const title = closetTitle(data.state);
	const meta: PageMeta = data.state.category
		? { title, crumbs: [{ label: 'Closet', href: CLOSET_PATH }, { label: title }] }
		: { title, crumbs: [{ label: 'Closet' }] };
	return { ...data, ...meta };
};
