// Starts the Pocket ID login. Work package D owns this file.

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { beginLogin } from '#lib/server/auth.ts';

export const GET: RequestHandler = async (event) => {
	let url: URL;
	try {
		url = await beginLogin(event, event.url.searchParams.get('returnTo') ?? '/');
	} catch (err) {
		// The text names the setting that is missing. It holds no secret.
		const message = err instanceof Error ? err.message : 'The login did not start.';
		return new Response(message, {
			status: 500,
			headers: { 'content-type': 'text/plain; charset=utf-8' }
		});
	}
	redirect(303, url);
};
