// The logic of the form action of the quick add screen. The route file wraps these functions.
// They take the services and the form data, so tests need no SvelteKit event.
// Server only: this file imports server code.

import { ValidationError } from '../server/errors';
import type { Services } from '../server/services';
import { itemUrl } from '../shell/nav';
import type { ItemDetail } from '../shared/types';
import { actionFailure, fileBuffer, uploadedFile, type ActionFailure } from './actions';
import { formText, isCategory, itemCreateFromForm, type FormIssue } from './form';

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

/** The submit button that the user pressed. "next" is the default. */
export type QuickAddIntent = 'next' | 'open';

export function quickAddIntent(data: FormData): QuickAddIntent {
	return formText(data, 'intent') === 'open' ? 'open' : 'next';
}

/**
 * What the route does after a good save. "next" stays on the screen and shows the item in the
 * "Added" strip.
 * "open" goes to the item screen. A refused photo always goes to the item screen.
 */
export interface QuickAddSaved {
	id: string;
	name: string;
	category: ItemDetail['category'];
	photoId: string | null;
}

export type QuickAddEnd = { kind: 'next'; saved: QuickAddSaved } | { kind: 'open'; url: string };

export function quickAddEnd(
	result: Extract<QuickAddResult, { ok: true }>,
	intent: QuickAddIntent
): QuickAddEnd {
	const { item, photoFailed } = result;
	if (photoFailed) return { kind: 'open', url: `${itemUrl(item.id)}?photoError=1` };
	if (intent === 'open') return { kind: 'open', url: itemUrl(item.id) };
	return {
		kind: 'next',
		saved: { id: item.id, name: item.name, category: item.category, photoId: item.primaryPhotoId }
	};
}

/** The first choices of the quick add form, from the query parameters. */
export function quickAddDefaults(url: URLSearchParams): { category: string; section: string } {
	const category = url.get('category') ?? '';
	return { category: isCategory(category) ? category : '', section: url.get('section') ?? '' };
}

const EMPTY_FIELD_MESSAGES: Record<string, string> = {
	category: 'Choose a category.',
	section: 'Choose a section, or pick Other and type a new one.',
	name: 'Enter a name for this item.'
};

/** Replaces the schema text of an empty required field with a short sentence that says what to do. */
export function quickAddIssues(issues: readonly FormIssue[]): FormIssue[] {
	return issues.map((issue) => {
		const message = EMPTY_FIELD_MESSAGES[issue.path];
		const isEmpty = /^(too small|invalid)/i.test(issue.message);
		return message && isEmpty ? { ...issue, message } : issue;
	});
}
