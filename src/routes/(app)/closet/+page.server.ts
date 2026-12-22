// The closet screen: search, filters and the grid of items. Select mode posts to `bulk`.

import { fail } from '@sveltejs/kit';
import { bulkAction } from '#lib/closet/actions.ts';
import { closetCrumbs, closetTitle } from '#lib/closet/filters.ts';
import { loadCloset } from '#lib/closet/load.ts';
import { servicesOf } from '#lib/server/services.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const data = await loadCloset(servicesOf(locals.user), url);
	// The closet of one location has the name of that location as its title.
	const meta: PageMeta = {
		title: closetTitle(data.state, data.locations),
		crumbs: closetCrumbs(data.state, data.locations)
	};
	return { ...data, ...meta };
};

export const actions: Actions = {
	bulk: async ({ request, locals }) => {
		const result = await bulkAction(servicesOf(locals.user), await request.formData());
		return result.ok ? { count: result.count } : fail(400, { error: result.error });
	}
};
