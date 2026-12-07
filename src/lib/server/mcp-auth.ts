// Auth for the MCP endpoint (/mcp). See docs/mcp-auth.md for the design and its sources.
//
// A request is accepted when one of these is true:
// 1. DEV_AUTH_BYPASS=1.
// 2. The bearer token equals MCP_API_TOKEN (static token, for local tests and other clients).
// 3. The bearer token is a JWT access token from Pocket ID (OIDC_ISSUER): good signature
//    (keys from the issuer's jwks_uri), `iss` equals the issuer, `aud` has one of
//    MCP_OAUTH_AUDIENCE, not expired, and `sub` is in OIDC_ALLOWED_SUBS when that list is set.
//
// Work package C implements case 3 (verifyOAuthToken). Cases 1 and 2 are done.
// The exported signatures are frozen.

import { timingSafeEqual } from 'node:crypto';
import { getEnv, type Env } from './env';

export interface McpPrincipal {
	/** How the request was accepted. */
	kind: 'dev' | 'static' | 'oauth';
	/** `sub` of the access token. "dev" or "static" for the other kinds. */
	subject: string;
	/** `client_id` of the access token, when it has one. */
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
		authorization_servers: env.oidc.issuer ? [env.oidc.issuer] : [],
		scopes_supported: env.mcp.scopes,
		bearer_methods_supported: ['header'],
		resource_name: 'fitcheck'
	};
}

function sameToken(given: string, expected: string): boolean {
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Checks a Pocket ID access token. Work package C implements this with `jose`
 * (createRemoteJWKSet + jwtVerify). Find the jwks_uri in the issuer's metadata
 * (`${issuer}/.well-known/openid-configuration`) and cache the key set.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/require-await
export async function verifyOAuthToken(token: string, env: Env = getEnv()): Promise<McpAuthResult> {
	return {
		ok: false,
		status: 401,
		error: 'invalid_token',
		description: 'OAuth access tokens are not supported yet'
	};
}

/** Decides if a request to /mcp can go on. It does not throw. */
export async function authenticateMcpRequest(
	request: Request,
	env: Env = getEnv()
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
		return {
			ok: true,
			principal: { kind: 'static', subject: 'static', clientId: null, scopes: [] }
		};
	}
	if (!env.oidc.issuer) {
		return { ok: false, status: 401, error: 'invalid_token', description: 'Unknown token' };
	}
	return verifyOAuthToken(token, env);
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
	if (env.mcp.scopes.length > 0) parts.push(`scope=${quote(env.mcp.scopes.join(' '))}`);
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
