// The OIDC callback. Work package D owns this file.

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { completeLogin } from '#lib/server/auth.ts';

export const GET: RequestHandler = async (event) => {
	const { returnTo } = await completeLogin(event);
	redirect(303, returnTo);
};
