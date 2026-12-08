// The login page. The button posts the default action, which starts the Pocket ID login.
// /auth/* is a public path, so locals.user is null here: the load reads the session itself.

import { fail, redirect } from '@sveltejs/kit';
import { beginLogin, cleanReturnTo, getSessionUser } from '#lib/server/auth.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const returnTo = cleanReturnTo(event.url.searchParams.get('returnTo'));
	if (await getSessionUser(event)) redirect(303, returnTo);
	return { title: 'Sign in' };
};

export const actions: Actions = {
	default: async (event) => {
		let url: URL;
		try {
			// beginLogin cleans returnTo again: it stays a path on this site.
			url = await beginLogin(event, event.url.searchParams.get('returnTo') ?? '/');
		} catch (err) {
			// The text names the setting that is missing. It holds no secret.
			const message = err instanceof Error ? err.message : 'The sign-in did not start.';
			return fail(400, { error: message });
		}
		// The URL is the Pocket ID authorization URL from discovery, or a path on this site with
		// DEV_AUTH_BYPASS=1. SvelteKit 3 refuses an external redirect without this option.
		redirect(303, url, { external: true });
	}
};
