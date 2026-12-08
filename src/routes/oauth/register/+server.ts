// Dynamic client registration (RFC 7591). Public: the MCP client calls it before the owner signs
// in. It stores nothing: the client id is a signed payload (src/lib/server/oauth.ts).

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOAuthDeps, OAuthError, registerClient } from '#lib/server/oauth.ts';

const oauthError = (error: OAuthError) =>
	json(
		{ error: error.code, error_description: error.message },
		{ status: error.status, headers: { 'cache-control': 'no-store' } }
	);

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body: unknown = await request.json().catch(() => null);
		const client = await registerClient(getOAuthDeps(), body);
		return json(
			{
				client_id: client.id,
				client_name: client.name,
				redirect_uris: client.redirectUris,
				token_endpoint_auth_method: 'none',
				grant_types: ['authorization_code', 'refresh_token'],
				response_types: ['code']
			},
			{ status: 201, headers: { 'cache-control': 'no-store' } }
		);
	} catch (error) {
		if (error instanceof OAuthError) return oauthError(error);
		throw error;
	}
};
