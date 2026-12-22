// The closet screen: search, filters and the grid of items. Select mode posts to `bulk`, and
// "Laundry done" posts to `laundry`.

import { fail } from '@sveltejs/kit';
import { closetTitle, CLOSET_PATH } from '#lib/closet/filters.ts';
import { loadCloset } from '#lib/closet/load.ts';
import { bulkFromForm } from '#lib/closet/select.ts';
import { NotFoundError, ValidationError } from '#lib/server/errors.ts';
import { servicesOf } from '#lib/server/services.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const data = await loadCloset(servicesOf(locals.user), url);
	const title = closetTitle(data.state);
	const meta: PageMeta = data.state.category
		? { title, crumbs: [{ label: 'Closet', href: CLOSET_PATH }, { label: title }] }
		: { title, crumbs: [{ label: 'Closet' }] };
	return { ...data, ...meta };
};

/** Maps a refused change to a 400 with a message for the toast. */
function refused(error: unknown) {
	if (error instanceof ValidationError) return fail(400, { error: error.message });
	if (error instanceof NotFoundError) {
		return fail(400, { error: 'Some items or the location are gone. Reload and try again.' });
	}
	throw error;
}

export const actions: Actions = {
	bulk: async ({ request, locals }) => {
		const form = bulkFromForm(await request.formData());
		if ('error' in form) return fail(400, { error: form.error });
		try {
			const count = await servicesOf(locals.user).items.bulkUpdate(form.ids, form.patch);
			return { count };
		} catch (error) {
			return refused(error);
		}
	},
	laundry: async ({ request, locals }) => {
		const locationId = (await request.formData()).get('locationId');
		if (typeof locationId !== 'string' || !locationId) {
			return fail(400, { error: 'Choose a location' });
		}
		try {
			const count = await servicesOf(locals.user).items.markClean(locationId);
			return { count };
		} catch (error) {
			return refused(error);
		}
	}
};
