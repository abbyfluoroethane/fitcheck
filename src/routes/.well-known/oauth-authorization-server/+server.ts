// OAuth authorization server metadata (RFC 8414). Public. fitcheck is its own authorization
// server for MCP clients (src/lib/server/oauth.ts).

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEnv } from '#lib/server/env.ts';
import { authorizationServerMetadata } from '#lib/server/oauth.ts';

export const GET: RequestHandler = () =>
	json(authorizationServerMetadata(getEnv().origin), {
		headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' }
	});
