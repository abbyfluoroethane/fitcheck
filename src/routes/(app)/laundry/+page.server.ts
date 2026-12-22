// The laundry screen: every dirty item of every location. "Laundry done" posts to `done`, and
// select mode posts to `bulk`.

import { fail } from '@sveltejs/kit';
import { bulkAction } from '#lib/closet/actions.ts';
import { laundryDone } from '#lib/laundry/actions.ts';
import { loadLaundry } from '#lib/laundry/load.ts';
import { servicesOf } from '#lib/server/services.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const meta: PageMeta = { title: 'Laundry', crumbs: [{ label: 'Laundry' }] };
	return { ...(await loadLaundry(servicesOf(locals.user))), ...meta };
};

export const actions: Actions = {
	done: async ({ request, locals }) => {
		const result = await laundryDone(servicesOf(locals.user), await request.formData());
		return result.ok ? { count: result.count } : fail(400, { error: result.error });
	},
	bulk: async ({ request, locals }) => {
		const result = await bulkAction(servicesOf(locals.user), await request.formData());
		return result.ok ? { count: result.count } : fail(400, { error: result.error });
	}
};
