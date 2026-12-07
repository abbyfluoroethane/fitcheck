// OAuth protected resource metadata (RFC 9728) of /mcp. Public.

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { protectedResourceMetadata } from '#lib/server/mcp-auth.ts';

export const GET: RequestHandler = () =>
	json(protectedResourceMetadata(), {
		headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' }
	});
