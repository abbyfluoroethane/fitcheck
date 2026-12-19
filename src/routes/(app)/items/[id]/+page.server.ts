// The item screen. Work package B owns this file.

import { error, fail } from '@sveltejs/kit';
import { NotFoundError } from '#lib/server/errors.ts';
import { servicesOf } from '#lib/server/services.ts';
import {
	addPhoto,
	addVariant,
	archiveItem,
	joinGroup,
	leaveGroup,
	removePhoto,
	removePhotoBackground,
	restorePhotoBackground,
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

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const { items, photos, profile } = servicesOf(locals.user);
	const item = await items.get(params.id);
	if (!item) error(404, 'No item with this id');
	const [categorySections, tags, fieldValues, sameSection, current] = await Promise.all([
		items.listSections(),
		items.listTags(),
		items.listFieldValues(),
		// The items that this one can join: same category, not in its group already.
		items.searchGroups({ category: item.category, limit: 200 }),
		profile.get()
	]);
	const currentSize =
		current.currentSizes.find((entry) => entry.sizeSystem === item.sizeSystem)?.size ?? null;
	const joinTargets = sameSection
		.filter((group) => group.groupId !== item.groupId)
		.map((group) => ({
			id: group.variants[0].id,
			name: group.name,
			brand: group.brand,
			section: group.section,
			photoId: group.variants.find((variant) => variant.primaryPhotoId)?.primaryPhotoId ?? null,
			count: group.variants.length
		}));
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
		fieldValues,
		joinTargets,
		currentSize,
		canRemoveBackground: photos.canRemoveBackground(),
		photoError: url.searchParams.get('photoError') === '1'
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
	save: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('save', () => saveItem(servicesOf(locals.user), params.id, data));
	},
	addPhoto: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('addPhoto', () => addPhoto(servicesOf(locals.user), params.id, data));
	},
	setPrimary: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('setPrimary', () => setPrimaryPhoto(servicesOf(locals.user), params.id, data));
	},
	removePhoto: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('removePhoto', () => removePhoto(servicesOf(locals.user), params.id, data));
	},
	addVariant: async ({ params, request, locals }) => {
		const data = await request.formData();
		const result = await addVariant(servicesOf(locals.user), params.id, data).catch((e) => {
			if (e instanceof NotFoundError) error(404, 'No item with this id');
			throw e;
		});
		if (!result.ok) {
			return fail(400, {
				action: 'addVariant',
				issues: issuesToMap(result.issues),
				values: result.values
			});
		}
		return { action: 'addVariant', ok: true as const, id: result.item?.id ?? null };
	},
	leaveGroup: ({ params, locals }) =>
		respond('leaveGroup', () => leaveGroup(servicesOf(locals.user), params.id)),
	joinGroup: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('joinGroup', () => joinGroup(servicesOf(locals.user), params.id, data));
	},
	removeBackground: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('removeBackground', () =>
			removePhotoBackground(servicesOf(locals.user), params.id, data)
		);
	},
	restoreBackground: async ({ params, request, locals }) => {
		const data = await request.formData();
		return respond('restoreBackground', () =>
			restorePhotoBackground(servicesOf(locals.user), params.id, data)
		);
	},
	archive: ({ params, locals }) =>
		respond('archive', () => archiveItem(servicesOf(locals.user), params.id)),
	unarchive: ({ params, locals }) =>
		respond('unarchive', () => unarchiveItem(servicesOf(locals.user), params.id))
};
