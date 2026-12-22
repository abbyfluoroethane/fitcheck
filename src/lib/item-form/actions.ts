// The logic of the form actions of the item screen. The route file wraps these functions. They take the services and the form data, so tests need no SvelteKit event.
// Server only: this file imports server code.

import { NotFoundError, ValidationError, type ValidationIssue } from '../server/errors';
import type { Services } from '../server/services';
import type { ItemDetail, VariantCreate } from '../shared/types';
import { formText, formValues, itemUpdateFromForm, type FormIssue } from './form';

export type ActionFailure = {
	ok: false;
	issues: FormIssue[];
	values: Record<string, string>;
};

export type ItemActionResult = { ok: true; item?: ItemDetail } | ActionFailure;

export const actionFailure = (issues: ValidationIssue[], data?: FormData): ActionFailure => ({
	ok: false,
	issues,
	values: data ? formValues(data) : {}
});

/** The uploaded file of a field, or null when the user chose none. */
export function uploadedFile(data: FormData, name: string): File | null {
	const value = data.get(name);
	return value instanceof File && value.size > 0 ? value : null;
}

export async function fileBuffer(file: File): Promise<Buffer> {
	return Buffer.from(await file.arrayBuffer());
}

async function guard(data: FormData | undefined, run: () => Promise<ItemDetail | void>) {
	try {
		const item = await run();
		return item ? ({ ok: true, item } as const) : ({ ok: true } as const);
	} catch (error) {
		if (error instanceof ValidationError) return actionFailure(error.issues, data);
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
	if (!file) return actionFailure([{ path: 'photo', message: 'Choose a photo first.' }]);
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

/** Takes the item out of its variant group. It becomes a base item of its own. */
export async function leaveGroup(services: Services, id: string): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, () => services.items.leaveGroup(id));
}

/** Moves the item into the group of the item in the form field `targetId`. */
export async function joinGroup(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	const targetId = formText(data, 'targetId');
	if (!targetId) return actionFailure([{ path: 'targetId', message: 'Choose an item first.' }]);
	if (!(await services.items.get(targetId))) {
		return actionFailure([{ path: 'targetId', message: 'That item is gone. Reload the page.' }]);
	}
	return guard(data, () => services.items.joinGroup(id, targetId));
}

/** Removes the background of a photo of the item, again from its original. */
export async function removePhotoBackground(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, async () => {
		await services.photos.removeBackground(await ownPhotoId(services, id, data));
	});
}

/** Puts the background of a photo back: the copies come from the original again. */
export async function restorePhotoBackground(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(undefined, async () => {
		await services.photos.restoreBackground(await ownPhotoId(services, id, data));
	});
}

/** Adds a variant of the item with the color, size, fit and fit notes of the form. Gives the new variant. */
export async function addVariant(
	services: Services,
	id: string,
	data: FormData
): Promise<ItemActionResult> {
	await mustGet(services, id);
	return guard(data, () =>
		services.items.addVariant(id, {
			color: formText(data, 'color'),
			sizeSystem: (formText(data, 'sizeSystem') || null) as VariantCreate['sizeSystem'],
			size: formText(data, 'size') || null,
			sizeWidth: (formText(data, 'sizeWidth') || null) as VariantCreate['sizeWidth'],
			fit: formText(data, 'fit') || null,
			fitNotes: formText(data, 'fitNotes') || null,
			// Empty: the service copies the location of the base item.
			...(formText(data, 'locationId') ? { locationId: formText(data, 'locationId') } : {})
		})
	);
}
