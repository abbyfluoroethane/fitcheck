// The bulk form action of select mode, for the closet and the laundry screen. The route files
// wrap it. It takes the services and the form data, so a test needs no SvelteKit event.
// Server only: this file imports server code.

import { NotFoundError, ValidationError } from '../server/errors';
import type { Services } from '../server/services';
import { bulkFromForm } from './select';

/** A change that worked, with the count of items. Or a refusal, with a text for the toast. */
export type BulkResult = { ok: true; count: number } | { ok: false; error: string };

/**
 * Gives the refusal of a service error: a ValidationError keeps its message, and a NotFoundError
 * says that something is gone. Throws any other error again.
 */
export function refusal(error: unknown): { ok: false; error: string } {
	if (error instanceof ValidationError) return { ok: false, error: error.message };
	if (error instanceof NotFoundError) {
		return { ok: false, error: 'Some items or the location are gone. Reload and try again.' };
	}
	throw error;
}

/** Moves the items of the form, or marks them clean or dirty (bulkFromForm, bulkUpdate). */
export async function bulkAction(
	services: Pick<Services, 'items'>,
	data: FormData
): Promise<BulkResult> {
	const form = bulkFromForm(data);
	if ('error' in form) return { ok: false, error: form.error };
	try {
		return { ok: true, count: await services.items.bulkUpdate(form.ids, form.patch) };
	} catch (error) {
		return refusal(error);
	}
}
