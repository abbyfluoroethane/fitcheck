// Request gate. Architect-owned: work packages do not change this file.
//
// - init: opens the database and applies the migrations when the server starts.
// - handle: every path needs a session, except the public paths (isPublicPath).
//   /mcp does its own auth in its route.

import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { getSessionUser, isPublicPath } from '#lib/server/auth.ts';
import { getServices } from '#lib/server/services.ts';

export const init: ServerInit = () => {
	getServices();
};

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname, search } = event.url;
	if (isPublicPath(pathname)) {
		event.locals.user = null;
		return resolve(event);
	}
	const user = await getSessionUser(event);
	if (!user) {
		if (event.request.method !== 'GET' || event.isDataRequest) {
			return new Response('Sign in first', { status: 401 });
		}
		redirect(303, `/auth/login?returnTo=${encodeURIComponent(pathname + search)}`);
	}
	event.locals.user = user;
	return resolve(event);
};
