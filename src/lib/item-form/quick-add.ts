// The logic of the form action of the quick add screen. The route file wraps these functions.
// They take the services and the form data, so tests need no SvelteKit event.
// Server only: this file imports server code.

import { ValidationError } from '../server/errors';
import type { Services } from '../server/services';
import type { ItemDetail } from '../shared/types';
import { actionFailure, fileBuffer, uploadedFile, type ActionFailure } from './actions';
import { isCategory, itemCreateFromForm } from './form';

export type QuickAddResult = { ok: true; item: ItemDetail; photoFailed: boolean } | ActionFailure;

/**
 * Quick add. Makes the item, then saves the photo when there is one. When the photo is refused,
 * the item stays and `photoFailed` is true, so the user can add the photo again on the item screen.
 */
export async function quickAdd(services: Services, data: FormData): Promise<QuickAddResult> {
	let item: ItemDetail;
	try {
		item = await services.items.create(itemCreateFromForm(data));
	} catch (error) {
		if (error instanceof ValidationError) return actionFailure(error.issues, data);
		throw error;
	}
	const file = uploadedFile(data, 'photo');
	if (!file) return { ok: true, item, photoFailed: false };
	try {
		await services.photos.save(item.id, await fileBuffer(file));
		return { ok: true, item: (await services.items.get(item.id)) ?? item, photoFailed: false };
	} catch (error) {
		if (error instanceof ValidationError) return { ok: true, item, photoFailed: true };
		throw error;
	}
}

/** Where quick add goes after a good save: an empty form with the same category and section. */
export function quickAddNextUrl(item: ItemDetail): string {
	const params = new URLSearchParams({
		category: item.category,
		section: item.section,
		saved: item.id
	});
	return `/add?${params}`;
}

/** The first choices of the quick add form, from the query parameters. */
export function quickAddDefaults(url: URLSearchParams): { category: string; section: string } {
	const category = url.get('category') ?? '';
	return { category: isCategory(category) ? category : '', section: url.get('section') ?? '' };
}
