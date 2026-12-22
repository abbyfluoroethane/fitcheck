// The quick add screen. The location starts on the closet filter, then the current location,
// then the default (quickAddLocation).

import { fail, redirect } from '@sveltejs/kit';
import { servicesOf } from '#lib/server/services.ts';
import {
	quickAdd,
	quickAddDefaults,
	quickAddEnd,
	quickAddIntent,
	quickAddIssues
} from '#lib/item-form/quick-add.ts';
import { issuesToMap } from '#lib/item-form/form.ts';
import { quickAddLocation } from '#lib/item-form/location.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals, parent }) => {
	const { items } = servicesOf(locals.user);
	// The app layout loads the live locations and the current location.
	const { locations, currentLocationId } = await parent();
	const meta: PageMeta = { title: 'Add item', crumbs: [{ label: 'Add item' }] };
	return {
		...meta,
		categorySections: await items.listSections(),
		fieldValues: await items.listFieldValues(),
		tags: await items.listTags(),
		defaults: {
			...quickAddDefaults(url.searchParams),
			locationId: quickAddLocation(locations, {
				param: url.searchParams.get('location'),
				currentId: currentLocationId
			})
		}
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const data = await request.formData();
		const result = await quickAdd(servicesOf(locals.user), data);
		if (!result.ok) {
			return fail(400, {
				issues: issuesToMap(quickAddIssues(result.issues)),
				values: result.values
			});
		}
		const end = quickAddEnd(result, quickAddIntent(data));
		if (end.kind === 'open') redirect(303, end.url);
		return { saved: end.saved };
	}
};
