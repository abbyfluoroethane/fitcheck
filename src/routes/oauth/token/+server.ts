// The token endpoint: the authorization_code and refresh_token grants. Public: the MCP client
// calls it from its own server, with a form post and no cookie. src/lib/server/csrf.ts lets this
// one path take cross-site form posts.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	exchangeCode,
	getOAuthDeps,
	isAllowedNow,
	OAuthError,
	refresh
} from '#lib/server/oauth.ts';

const headers = { 'cache-control': 'no-store' };

export const POST: RequestHandler = async ({ request }) => {
	const form = Object.fromEntries(new URLSearchParams(await request.text().catch(() => '')));
	try {
		const grant = form.grant_type;
		if (grant !== 'authorization_code' && grant !== 'refresh_token') {
			throw new OAuthError('unsupported_grant_type', 'Use authorization_code or refresh_token.');
		}
		const deps = getOAuthDeps();
		const out =
			grant === 'authorization_code'
				? await exchangeCode(deps, form, isAllowedNow)
				: await refresh(deps, form, isAllowedNow);
		return json(out, { headers });
	} catch (error) {
		if (error instanceof OAuthError) {
			return json(
				{ error: error.code, error_description: error.message },
				{ status: error.status, headers }
			);
		}
		throw error;
	}
};
