// Signs the user out. Work package D owns this file.

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logout } from '#lib/server/auth.ts';

export const POST: RequestHandler = async (event) => {
	await logout(event);
	redirect(303, '/');
};
