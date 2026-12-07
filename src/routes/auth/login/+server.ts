// Starts the Pocket ID login. Work package D owns this file.

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { beginLogin } from '#lib/server/auth.ts';

export const GET: RequestHandler = async (event) => {
	const url = await beginLogin(event, event.url.searchParams.get('returnTo') ?? '/');
	redirect(303, url);
};
