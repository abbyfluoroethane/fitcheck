// The logic of the form actions of the quick add screen and the item screen. The route files wrap
// these functions. They take the services and the form data, so tests need no SvelteKit event.
// Server only: this file imports server code.

import { NotFoundError, ValidationError, type ValidationIssue } from '../server/errors';
import type { Services } from '../server/services';
import type { ItemDetail } from '../shared/types';
import {
	formText,
	formValues,
	itemCreateFromForm,
	itemUpdateFromForm,
	isCategory,
	type FormIssue
} from './form';

export type ActionFailure = {
	ok: false;
	issues: FormIssue[];
	values: Record<string, string>;
};

export type QuickAddResult = { ok: true; item: ItemDetail; photoFailed: boolean } | ActionFailure;

export type ItemActionResult = { ok: true; item?: ItemDetail } | ActionFailure;

const fail = (issues: ValidationIssue[], data?: FormData): ActionFailure => ({
	ok: false,
	issues,
	values: data ? formValues(data) : {}
});

/** The uploaded file of a field, or null when the user chose none. */
export function uploadedFile(data: FormData, name: string): File | null {
	const value = data.get(name);
	return value instanceof File && value.size > 0 ? value : null;
}

async function fileBuffer(file: File): Promise<Buffer> {
	return Buffer.from(await file.arrayBuffer());
}

/**
 * Quick add. Makes the item, then saves the photo when there is one. When the photo is refused,
 * the item stays and `photoFailed` is true, so the user can add the photo again on the item screen.
 */
export async function quickAdd(services: Services, data: FormData): Promise<QuickAddResult> {
	let item: ItemDetail;
	try {
		item = await services.items.create(itemCreateFromForm(data));
	} catch (error) {
		if (error instanceof ValidationError) return fail(error.issues, data);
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

async function guard(data: FormData | undefined, run: () => Promise<ItemDetail | void>) {
	try {
		const item = await run();
		return item ? ({ ok: true, item } as const) : ({ ok: true } as const);
	} catch (error) {
		if (error instanceof ValidationError) return fail(error.issues, data);
		throw error;
	}
}

/** Throws NotFoundError when the item does not exist. */
async function mustGet(services: Services, id: string): Promise<ItemDetail> {
	const item = await services.items.get(id);
	if (!item) throw new NotFoundError('item', id);
	return item;
}

/** Checks that the photo of the form belongs to the item. */
async function ownPhotoId(services: Services, id: string, data: FormData): Promise<string> {
	const photoId = formText(data, 'photoId');
	const photos = await services.photos.list(id);
	if (!photos.some((photo) => photo.id === photoId)) {
		throw new ValidationError([
			{ path: 'photoId', message: 'This photo does not belong to this item. Reload the page.' }
		]);
	}
	return photoId;
}

export async function saveItem(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(data, () => services.items.update(id, itemUpdateFromForm(data)));
}

export async function addPhoto(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	const file = uploadedFile(data, 'photo');
	if (!file) return fail([{ path: 'photo', message: 'Choose a photo first.' }]);
	return guard(data, async () => {
		await services.photos.save(id, await fileBuffer(file), {
			makePrimary: data.get('makePrimary') !== null
		});
	}).then((result) =>
		result.ok ? result : { ...result, issues: result.issues.map(toPhotoIssue), values: {} }
	);
}

const toPhotoIssue = (issue: FormIssue): FormIssue => ({ ...issue, path: 'photo' });

export async function setPrimaryPhoto(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, async () => {
		await services.photos.setPrimary(await ownPhotoId(services, id, data));
	});
}

/** Removes a photo. The form must say `confirmed=1`, so a stray click does not delete a photo. */
export async function removePhoto(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, async () => {
		const photoId = await ownPhotoId(services, id, data);
		if (formText(data, 'confirmed') !== '1') {
			throw new ValidationError([
				{ path: 'photoId', message: 'Confirm first. The photo is not removed.' }
			]);
		}
		await services.photos.remove(photoId);
	});
}

export async function archiveItem(services: Services, id: string): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, () => services.items.archive(id));
}

export async function unarchiveItem(services: Services, id: string): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, () => services.items.unarchive(id));
}
