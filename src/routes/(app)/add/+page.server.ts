// The quick add screen. Work package C owns this file.

import { fail, redirect } from '@sveltejs/kit';
import { getServices } from '#lib/server/services.ts';
import { quickAdd, quickAddDefaults, quickAddNextUrl } from '#lib/item-form/quick-add.ts';
import { issuesToMap } from '#lib/item-form/form.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const { items } = getServices();
	const defaults = quickAddDefaults(url.searchParams);
	const savedId = url.searchParams.get('saved');
	const saved = savedId ? await items.get(savedId) : null;
	const meta: PageMeta = { title: 'Add item', crumbs: [{ label: 'Add item' }] };
	return {
		...meta,
		categorySections: await items.listSections(),
		defaults,
		saved: saved ? { id: saved.id, name: saved.name } : null
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const result = await quickAdd(getServices(), data);
		if (!result.ok) {
			return fail(400, { issues: issuesToMap(result.issues), values: result.values });
		}
		if (result.photoFailed) redirect(303, `/items/${result.item.id}?photoError=1`);
		redirect(303, quickAddNextUrl(result.item));
	}
};
