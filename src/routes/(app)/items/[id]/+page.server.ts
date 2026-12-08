// The item screen. Work package B owns this file.

import { error, fail } from '@sveltejs/kit';
import { NotFoundError } from '#lib/server/errors.ts';
import { getServices } from '#lib/server/services.ts';
import {
	addPhoto,
	archiveItem,
	removePhoto,
	saveItem,
	setPrimaryPhoto,
	unarchiveItem,
	type ItemActionResult
} from '#lib/item-form/actions.ts';
import { closetUrl } from '#lib/closet/filters.ts';
import { issuesToMap } from '#lib/item-form/form.ts';
import { CATEGORY_LABELS } from '#lib/shared/types.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const { items } = getServices();
	const item = await items.get(params.id);
	if (!item) error(404, 'No item with this id');
	const [categorySections, tags, colors] = await Promise.all([
		items.listSections(),
		items.listTags(),
		items.listColors()
	]);
	const confirm = url.searchParams.get('confirmRemove');
	const meta: PageMeta = {
		title: item.name,
		crumbs: [
			{ label: 'Closet', href: closetUrl() },
			{ label: CATEGORY_LABELS[item.category], href: closetUrl({ category: item.category }) },
			{ label: item.name }
		]
	};
	return {
		...meta,
		item,
		categorySections,
		tags,
		colors,
		photoError: url.searchParams.get('photoError') === '1',
		confirmRemove: item.photos.some((photo) => photo.id === confirm) ? confirm : null
	};
};

/** Maps a result to what SvelteKit wants. The `action` name tells the page which form failed. */
async function respond(action: string, run: () => Promise<ItemActionResult>) {
	let result: ItemActionResult;
	try {
		result = await run();
	} catch (e) {
		if (e instanceof NotFoundError) error(404, 'No item with this id');
		throw e;
	}
	if (!result.ok) {
		return fail(400, { action, issues: issuesToMap(result.issues), values: result.values });
	}
	return { action, ok: true as const };
}

export const actions: Actions = {
	save: async ({ params, request }) => {
		const data = await request.formData();
		return respond('save', () => saveItem(getServices(), params.id, data));
	},
	addPhoto: async ({ params, request }) => {
		const data = await request.formData();
		return respond('addPhoto', () => addPhoto(getServices(), params.id, data));
	},
	setPrimary: async ({ params, request }) => {
		const data = await request.formData();
		return respond('setPrimary', () => setPrimaryPhoto(getServices(), params.id, data));
	},
	removePhoto: async ({ params, request }) => {
		const data = await request.formData();
		return respond('removePhoto', () => removePhoto(getServices(), params.id, data));
	},
	archive: ({ params }) => respond('archive', () => archiveItem(getServices(), params.id)),
	unarchive: ({ params }) => respond('unarchive', () => unarchiveItem(getServices(), params.id))
};
