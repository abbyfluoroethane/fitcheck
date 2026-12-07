// Auth for the MCP endpoint (/mcp). See docs/mcp-auth.md for the design and its sources.
//
// A request is accepted when one of these is true:
// 1. DEV_AUTH_BYPASS=1.
// 2. The bearer token equals MCP_API_TOKEN (static token, for local tests and other clients).
// 3. The bearer token is a JWT access token from Pocket ID (OIDC_ISSUER): good signature
//    (keys from the issuer's jwks_uri), `iss` equals the issuer, `aud` has one of
//    MCP_OAUTH_AUDIENCE, not expired, and `sub` is in OIDC_ALLOWED_SUBS when that list is set.
//
// The exported signatures are frozen.

import { timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTVerifyGetKey } from 'jose';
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

/** Allowed difference between our clock and the clock of the issuer, in seconds. */
const CLOCK_TOLERANCE_SECONDS = 30;
/** Time limit of the discovery request, in milliseconds. */
const DISCOVERY_TIMEOUT_MS = 5000;

/** One key set per issuer, for the life of the process. A failed discovery is not cached. */
const keySets = new Map<string, Promise<JWTVerifyGetKey>>();

/** For tests only: drops the cached key sets. */
export function resetKeySetsForTests(): void {
	keySets.clear();
}

/** Reads the jwks_uri of the issuer from its OpenID Connect discovery document. */
async function discoverKeySet(issuer: string): Promise<JWTVerifyGetKey> {
	const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS)
	});
	if (!response.ok) throw new Error(`discovery answered HTTP ${response.status}`);
	const metadata = (await response.json()) as { jwks_uri?: unknown };
	if (typeof metadata.jwks_uri !== 'string') throw new Error('discovery has no jwks_uri');
	return createRemoteJWKSet(new URL(metadata.jwks_uri));
}

function keySetFor(issuer: string): Promise<JWTVerifyGetKey> {
	let keySet = keySets.get(issuer);
	if (!keySet) {
		keySet = discoverKeySet(issuer);
		keySets.set(issuer, keySet);
		// Try again on the next request when discovery fails.
		keySet.catch(() => keySets.delete(issuer));
	}
	return keySet;
}

const invalid = (description: string): McpAuthResult => ({
	ok: false,
	status: 401,
	error: 'invalid_token',
	description
});

/** Plain words for a jose error. The text never contains token content. */
function describeJoseError(error: InstanceType<typeof joseErrors.JOSEError>): string | null {
	if (error instanceof joseErrors.JWTExpired) return 'The token expired. Sign in again';
	if (error instanceof joseErrors.JWTClaimValidationFailed) {
		return `The token has a wrong or missing "${error.claim}" claim`;
	}
	if (error instanceof joseErrors.JWSSignatureVerificationFailed) {
		return 'The token signature is not valid';
	}
	if (error instanceof joseErrors.JWKSNoMatchingKey) {
		return 'The token is signed with a key that the issuer does not list';
	}
	if (
		error instanceof joseErrors.JWSInvalid ||
		error instanceof joseErrors.JWTInvalid ||
		error instanceof joseErrors.JOSENotSupported ||
		error instanceof joseErrors.JOSEAlgNotAllowed ||
		error instanceof joseErrors.JWKSMultipleMatchingKeys
	) {
		return 'The token is not a valid signed JWT';
	}
	// JWKSTimeout, JWKSInvalid and other errors: a problem with the issuer, not the token.
	return null;
}

const scopesOf = (payload: Record<string, unknown>): string[] => {
	if (typeof payload.scope === 'string') return payload.scope.split(' ').filter(Boolean);
	if (Array.isArray(payload.scp)) {
		return payload.scp.filter((scope): scope is string => typeof scope === 'string');
	}
	return [];
};

/**
 * Checks a Pocket ID access token: signature (keys from the jwks_uri of the issuer), `iss`,
 * `aud`, `exp` (required), and `sub` against OIDC_ALLOWED_SUBS. It does not throw.
 * `keySet` replaces the discovery and the remote key set. Tests use it to need no network.
 */
export async function verifyOAuthToken(
	token: string,
	env: Env = getEnv(),
	keySet?: JWTVerifyGetKey
): Promise<McpAuthResult> {
	const issuer = env.oidc.issuer;
	if (!issuer) return invalid('Unknown token');
	let payload: Record<string, unknown>;
	try {
		// jose parses the token before it asks for a key. So text that is not a JWT never
		// starts a discovery request.
		const keys: JWTVerifyGetKey =
			keySet ?? (async (header, input) => (await keySetFor(issuer))(header, input));
		({ payload } = await jwtVerify(token, keys, {
			issuer,
			audience: env.mcp.audiences,
			// Asymmetric algorithms only. The keys come from the Pocket ID JWKS.
			algorithms: [
				'RS256',
				'RS384',
				'RS512',
				'PS256',
				'PS384',
				'PS512',
				'ES256',
				'ES384',
				'ES512',
				'EdDSA'
			],
			requiredClaims: ['exp', 'sub'],
			clockTolerance: CLOCK_TOLERANCE_SECONDS
		}));
	} catch (error) {
		const description = error instanceof joseErrors.JOSEError ? describeJoseError(error) : null;
		if (description) return invalid(description);
		console.error('MCP auth: could not check the token with the issuer', error);
		return invalid('The server could not check the token with the issuer. Try again later');
	}
	const subject = String(payload.sub);
	if (!env.oidc.allowAnyUser && !env.oidc.allowedSubs.includes(subject)) {
		return {
			ok: false,
			status: 403,
			error: 'insufficient_scope',
			description: 'This user is not permitted to use fitcheck'
		};
	}
	const clientId =
		typeof payload.client_id === 'string'
			? payload.client_id
			: typeof payload.azp === 'string'
				? payload.azp
				: null;
	return {
		ok: true,
		principal: { kind: 'oauth', subject, clientId, scopes: scopesOf(payload) }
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
