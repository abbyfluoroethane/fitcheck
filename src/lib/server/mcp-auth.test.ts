import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readEnv } from './env';
import {
	authenticateMcpRequest,
	mcpAuthErrorResponse,
	protectedResourceMetadata,
	resetKeySetsForTests,
	verifyOAuthToken
} from './mcp-auth';

const env = readEnv({
	ORIGIN: 'https://fitcheck.example.com/',
	OIDC_ISSUER: 'https://id.example.com/',
	MCP_API_TOKEN: 'secret-token'
});

const request = (authorization?: string) =>
	new Request('https://fitcheck.example.com/mcp', {
		method: 'POST',
		headers: authorization ? { authorization } : {}
	});

describe('MCP auth', () => {
	it('accepts the static token', async () => {
		const result = await authenticateMcpRequest(request('Bearer secret-token'), env);
		expect(result).toMatchObject({ ok: true, principal: { kind: 'static' } });
	});

	it('rejects a request with no token with 401 and a resource_metadata pointer', async () => {
		const result = await authenticateMcpRequest(request(), env);
		expect(result).toMatchObject({ ok: false, status: 401, error: null });
		if (result.ok) throw new Error('expected a failure');
		const response = mcpAuthErrorResponse(result, env);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer resource_metadata="https://fitcheck.example.com/.well-known/oauth-protected-resource/mcp", scope="openid"'
		);
	});

	it('rejects a wrong token with invalid_token', async () => {
		const result = await authenticateMcpRequest(request('Bearer wrong'), env);
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});

	it('accepts every request with DEV_AUTH_BYPASS=1', async () => {
		const dev = readEnv({ DEV_AUTH_BYPASS: '1' });
		expect(await authenticateMcpRequest(request(), dev)).toMatchObject({
			ok: true,
			principal: { kind: 'dev' }
		});
	});

	it('describes /mcp as a protected resource of the issuer', () => {
		expect(protectedResourceMetadata(env)).toMatchObject({
			resource: 'https://fitcheck.example.com/mcp',
			authorization_servers: ['https://id.example.com'],
			scopes_supported: ['openid']
		});
	});
});

// ---- Pocket ID access tokens ----
// The tests make an RSA key pair and a local key set, so they need no network.

const ISSUER = 'https://id.example.com';
const RESOURCE = 'https://fitcheck.example.com/mcp';
const ABBY = 'abby-sub';

const oauthEnv = (extra: Record<string, string> = {}) =>
	readEnv({
		ORIGIN: 'https://fitcheck.example.com',
		OIDC_ISSUER: `${ISSUER}/`,
		OIDC_ALLOWED_SUBS: ABBY,
		MCP_API_TOKEN: 'secret-token',
		...extra
	});

const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
const jwk = { ...(await exportJWK(publicKey)), kid: 'key-1', alg: 'RS256', use: 'sig' };
const jwks = { keys: [jwk] };
const localKeys = createLocalJWKSet(jwks);
const other = await generateKeyPair('RS256');

interface TokenOptions {
	iss?: string;
	aud?: string | string[];
	sub?: string;
	exp?: number | null;
	key?: CryptoKey;
	claims?: Record<string, unknown>;
}

const now = () => Math.floor(Date.now() / 1000);

function signToken(options: TokenOptions = {}): Promise<string> {
	const jwt = new SignJWT({
		client_id: 'claude-client',
		scope: 'openid offline_access',
		...options.claims
	})
		.setProtectedHeader({ alg: 'RS256', kid: 'key-1', typ: 'at+jwt' })
		.setIssuer(options.iss ?? ISSUER)
		.setAudience(options.aud ?? RESOURCE)
		.setSubject(options.sub ?? ABBY)
		.setIssuedAt();
	if (options.exp !== null) jwt.setExpirationTime(options.exp ?? now() + 600);
	return jwt.sign(options.key ?? privateKey);
}

/** A JWT with alg "none" and no signature. */
function unsignedToken(): string {
	const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
	return `${part({ alg: 'none', typ: 'JWT' })}.${part({ iss: ISSUER, aud: RESOURCE, sub: ABBY, exp: now() + 600 })}.`;
}

describe('verifyOAuthToken', () => {
	it('accepts a good token and gives the principal', async () => {
		const result = await verifyOAuthToken(await signToken(), oauthEnv(), localKeys);
		expect(result).toEqual({
			ok: true,
			principal: {
				kind: 'oauth',
				subject: ABBY,
				clientId: 'claude-client',
				scopes: ['openid', 'offline_access']
			}
		});
	});

	it('reads azp and scp when client_id and scope are absent', async () => {
		const token = await signToken({
			claims: { client_id: undefined, scope: undefined, azp: 'other-client', scp: ['openid'] }
		});
		const result = await verifyOAuthToken(token, oauthEnv(), localKeys);
		expect(result).toMatchObject({
			ok: true,
			principal: { clientId: 'other-client', scopes: ['openid'] }
		});
	});

	it.each([
		['wrong issuer', { iss: 'https://evil.example.com' }],
		['wrong audience', { aud: 'https://other.example.com/mcp' }],
		['expired', { exp: now() - 3600 }],
		['no exp', { exp: null }],
		['bad signature', { key: other.privateKey }]
	] satisfies [string, TokenOptions][])('rejects a token with %s with 401', async (_, options) => {
		const result = await verifyOAuthToken(await signToken(options), oauthEnv(), localKeys);
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});

	it('rejects a token with alg none with 401', async () => {
		const result = await verifyOAuthToken(unsignedToken(), oauthEnv(), localKeys);
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});

	it('rejects text that is not a JWT with 401', async () => {
		const result = await verifyOAuthToken('not-a-jwt', oauthEnv(), localKeys);
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});

	it('puts no token content in the description', async () => {
		const result = await verifyOAuthToken(
			await signToken({ iss: 'https://evil.example.com' }),
			oauthEnv(),
			localKeys
		);
		if (result.ok) throw new Error('expected a failure');
		expect(result.description).not.toContain('evil');
		expect(result.description).toContain('iss');
	});

	it('accepts aud as a list that contains the resource', async () => {
		const token = await signToken({ aud: [ISSUER, RESOURCE] });
		expect(await verifyOAuthToken(token, oauthEnv(), localKeys)).toMatchObject({ ok: true });
	});

	it('accepts both values of MCP_OAUTH_AUDIENCE', async () => {
		const env = oauthEnv({ MCP_OAUTH_AUDIENCE: `${RESOURCE},claude-client` });
		for (const aud of [RESOURCE, 'claude-client']) {
			expect(await verifyOAuthToken(await signToken({ aud }), env, localKeys)).toMatchObject({
				ok: true
			});
		}
		const wrong = await verifyOAuthToken(await signToken({ aud: 'third' }), env, localKeys);
		expect(wrong).toMatchObject({ ok: false, status: 401 });
	});

	it('rejects a sub outside OIDC_ALLOWED_SUBS with 403', async () => {
		const result = await verifyOAuthToken(
			await signToken({ sub: 'stranger' }),
			oauthEnv(),
			localKeys
		);
		expect(result).toMatchObject({ ok: false, status: 403, error: 'insufficient_scope' });
		if (result.ok) throw new Error('expected a failure');
		expect(mcpAuthErrorResponse(result, oauthEnv()).status).toBe(403);
	});

	it('refuses every sub when OIDC_ALLOWED_SUBS is empty', async () => {
		const env = oauthEnv({ OIDC_ALLOWED_SUBS: '' });
		const result = await verifyOAuthToken(await signToken({ sub: 'anyone' }), env, localKeys);
		expect(result).toMatchObject({ ok: false, status: 403 });
	});

	it('accepts every sub with OIDC_ALLOW_ANY_USER=1', async () => {
		const env = oauthEnv({ OIDC_ALLOWED_SUBS: '', OIDC_ALLOW_ANY_USER: '1' });
		const result = await verifyOAuthToken(await signToken({ sub: 'anyone' }), env, localKeys);
		expect(result).toMatchObject({ ok: true, principal: { subject: 'anyone' } });
	});

	it('refuses an HS256 token', async () => {
		const { SignJWT } = await import('jose');
		const token = await new SignJWT({ sub: 'anyone' })
			.setProtectedHeader({ alg: 'HS256' })
			.setIssuedAt()
			.setExpirationTime('5m')
			.sign(new TextEncoder().encode('x'.repeat(32)));
		const result = await verifyOAuthToken(token, oauthEnv(), localKeys);
		expect(result.ok).toBe(false);
	});

	it('gives the 401 header resource_metadata, scope and invalid_token for a bad token', async () => {
		const result = await verifyOAuthToken(
			await signToken({ exp: now() - 3600 }),
			oauthEnv(),
			localKeys
		);
		if (result.ok) throw new Error('expected a failure');
		const header = mcpAuthErrorResponse(result, oauthEnv()).headers.get('www-authenticate') ?? '';
		expect(header).toMatch(/^Bearer /);
		expect(header).toContain('error="invalid_token"');
		expect(header).toContain(
			'resource_metadata="https://fitcheck.example.com/.well-known/oauth-protected-resource/mcp"'
		);
		expect(header).toContain('scope="openid"');
	});
});

describe('verifyOAuthToken with discovery', () => {
	beforeEach(() => resetKeySetsForTests());
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		resetKeySetsForTests();
	});

	/** A fetch that serves the discovery document and the key set of the issuer. */
	function fakeIssuer() {
		const fetchMock = vi.fn((input: string | URL | Request) => {
			const url = input instanceof Request ? input.url : String(input);
			if (url === `${ISSUER}/.well-known/openid-configuration`) {
				return Promise.resolve(
					Response.json({ issuer: ISSUER, jwks_uri: `${ISSUER}/.well-known/jwks.json` })
				);
			}
			if (url === `${ISSUER}/.well-known/jwks.json`) return Promise.resolve(Response.json(jwks));
			return Promise.resolve(new Response('not found', { status: 404 }));
		});
		vi.stubGlobal('fetch', fetchMock);
		return fetchMock;
	}

	it('finds the key set through jwks_uri and caches the discovery', async () => {
		const fetchMock = fakeIssuer();
		const env = oauthEnv();
		expect(await verifyOAuthToken(await signToken(), env)).toMatchObject({ ok: true });
		expect(await verifyOAuthToken(await signToken(), env)).toMatchObject({ ok: true });
		const discoveries = fetchMock.mock.calls.filter(([input]) =>
			String(input instanceof Request ? input.url : input).endsWith('openid-configuration')
		);
		expect(discoveries).toHaveLength(1);
	});

	it('goes through authenticateMcpRequest for a JWT bearer token', async () => {
		fakeIssuer();
		const result = await authenticateMcpRequest(request(`Bearer ${await signToken()}`), oauthEnv());
		expect(result).toMatchObject({ ok: true, principal: { kind: 'oauth', subject: ABBY } });
	});

	it('still accepts the static token when the issuer is set', async () => {
		const fetchMock = fakeIssuer();
		const result = await authenticateMcpRequest(request('Bearer secret-token'), oauthEnv());
		expect(result).toMatchObject({ ok: true, principal: { kind: 'static' } });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('gives 401 and does not throw when the issuer cannot be reached', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.reject(new TypeError('fetch failed')))
		);
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const result = await verifyOAuthToken(await signToken(), oauthEnv());
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
		expect(log).toHaveBeenCalled();
	});

	it('tries the discovery again after a failure', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.reject(new TypeError('fetch failed')))
		);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await verifyOAuthToken(await signToken(), oauthEnv());
		fakeIssuer();
		expect(await verifyOAuthToken(await signToken(), oauthEnv())).toMatchObject({ ok: true });
	});

	it('gives 401 when the discovery has no jwks_uri', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve(Response.json({ issuer: ISSUER })))
		);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const result = await verifyOAuthToken(await signToken(), oauthEnv());
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});
});

describe('verifyOAuthToken before discovery', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('makes no request for text that is not a JWT', async () => {
		const fetchMock = vi.fn(() => Promise.reject(new Error('no network in tests')));
		vi.stubGlobal('fetch', fetchMock);
		const result = await authenticateMcpRequest(request('Bearer wrong'), oauthEnv());
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
