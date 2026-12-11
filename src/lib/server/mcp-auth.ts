// Auth for the MCP endpoint (/mcp). See docs/mcp-auth.md for the design and its sources.
//
// A request is accepted when one of these is true:
// 1. DEV_AUTH_BYPASS=1.
// 2. The bearer token equals MCP_API_TOKEN (static token, for local tests and other clients).
//    It acts as the first admin (firstAdmin in auth.ts).
// 3. The bearer token is an access token that fitcheck issued (oauth.ts): its connection is not
//    revoked or expired, and the user who approved it may still sign in.
//
// The subject of the principal is the user whose wardrobe the tools see.

import { timingSafeEqual } from 'node:crypto';
import { firstAdmin, isAllowedSub } from './auth';
import { getDb, type Db } from './db';
import { getEnv, type Env } from './env';
import { findGrant } from './oauth';

export interface McpPrincipal {
	/** How the request was accepted. */
	kind: 'dev' | 'static' | 'oauth';
	/**
	 * The user whose wardrobe the tools see: the Pocket ID user who approved the connection,
	 * the first admin for the static token, or "dev".
	 */
	subject: string;
	/** The client name of the connection, for an OAuth token. */
	clientId: string | null;
	scopes: string[];
}

export type McpAuthResult =
	| { ok: true; principal: McpPrincipal }
	| {
			ok: false;
			/** 401: no token or a bad token. 403: a good token that is not permitted. */
			status: 401 | 403;
			/** OAuth error code for the WWW-Authenticate header. Null when there was no token. */
			error: 'invalid_token' | 'insufficient_scope' | null;
			description: string;
	  };

/** Path of the protected resource metadata (RFC 9728) for a resource at /mcp. */
export const RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource/mcp';

/** The protected resource metadata document (RFC 9728) of /mcp. */
export function protectedResourceMetadata(env: Env = getEnv()): Record<string, unknown> {
	return {
		resource: env.mcp.resource,
		authorization_servers: [env.origin],
		bearer_methods_supported: ['header'],
		resource_name: 'fitcheck'
	};
}

function sameToken(given: string, expected: string): boolean {
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** Decides if a request to /mcp can go on. It does not throw. Async to keep its signature. */
// eslint-disable-next-line @typescript-eslint/require-await
export async function authenticateMcpRequest(
	request: Request,
	env: Env = getEnv(),
	db: Db = getDb()
): Promise<McpAuthResult> {
	if (env.devAuthBypass) {
		return { ok: true, principal: { kind: 'dev', subject: 'dev', clientId: null, scopes: [] } };
	}
	const header = request.headers.get('authorization') ?? '';
	const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
	if (!match) {
		return { ok: false, status: 401, error: null, description: 'Bearer token required' };
	}
	const token = match[1];
	if (env.mcp.apiToken && sameToken(token, env.mcp.apiToken)) {
		const admin = firstAdmin(env);
		if (!admin) {
			return {
				ok: false,
				status: 403,
				error: 'insufficient_scope',
				description: 'The static token needs an admin in OIDC_ALLOWED_SUBS'
			};
		}
		return {
			ok: true,
			principal: { kind: 'static', subject: admin, clientId: null, scopes: [] }
		};
	}
	const grant = findGrant({ db }, token);
	if (!grant) {
		return {
			ok: false,
			status: 401,
			error: 'invalid_token',
			description: 'The token is not valid, has expired or was revoked. Connect again'
		};
	}
	if (!isAllowedSub(grant.subject, env.oidc.allowedSubs, env.oidc.allowAnyUser)) {
		return {
			ok: false,
			status: 403,
			error: 'insufficient_scope',
			description: 'This user is not permitted to use fitcheck'
		};
	}
	return {
		ok: true,
		principal: { kind: 'oauth', subject: grant.subject, clientId: grant.clientName, scopes: [] }
	};
}

const quote = (value: string) => `"${value.replace(/[\\"]/g, '')}"`;

/**
 * Makes the 401 or 403 response for a request that is not accepted. The WWW-Authenticate
 * header points the client at the protected resource metadata, as the MCP authorization spec
 * and Claude require.
 */
export function mcpAuthErrorResponse(
	result: Extract<McpAuthResult, { ok: false }>,
	env: Env = getEnv()
): Response {
	const parts: string[] = [];
	if (result.error) {
		parts.push(`error=${quote(result.error)}`);
		parts.push(`error_description=${quote(result.description)}`);
	}
	parts.push(`resource_metadata=${quote(env.origin + RESOURCE_METADATA_PATH)}`);
	return new Response(
		JSON.stringify({
			error: result.error ?? 'unauthorized',
			error_description: result.description
		}),
		{
			status: result.status,
			headers: {
				'content-type': 'application/json',
				'cache-control': 'no-store',
				'www-authenticate': `Bearer ${parts.join(', ')}`
			}
		}
	);
}
