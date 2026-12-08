// Signs the user out, then shows the login page.

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logout } from '#lib/server/auth.ts';

export const POST: RequestHandler = async (event) => {
	await logout(event);
	redirect(303, '/auth/login');
};
