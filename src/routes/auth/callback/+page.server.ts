// Pocket ID sends the browser back here. The load finishes the login and goes on to returnTo.
// On a failure it throws a 400 error. +error.svelte here shows the message.

import { error, redirect } from '@sveltejs/kit';
import { completeLogin } from '#lib/server/auth.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	let returnTo: string;
	try {
		({ returnTo } = await completeLogin(event));
	} catch (err) {
		// completeLogin throws plain messages with no secret in them.
		error(400, err instanceof Error ? err.message : 'The sign-in failed.');
	}
	// completeLogin gives a clean path on this site.
	redirect(303, returnTo);
};
