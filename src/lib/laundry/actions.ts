// The "Laundry done" form action of the laundry screen. The route file wraps it. It takes the
// services and the form data, so a test needs no SvelteKit event.
// Server only: this file imports server code.

import { refusal, type BulkResult } from '../closet/actions';
import type { Services } from '../server/services';

/**
 * Marks every dirty item clean. With a `locationId` in the form, only the dirty items of that
 * location.
 */
export async function laundryDone(
	services: Pick<Services, 'items'>,
	data: FormData
): Promise<BulkResult> {
	const locationId = data.get('locationId');
	try {
		const count = await services.items.markClean(
			typeof locationId === 'string' && locationId ? locationId : undefined
		);
		return { ok: true, count };
	} catch (error) {
		return refusal(error);
	}
}
