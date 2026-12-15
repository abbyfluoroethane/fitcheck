import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readEnv } from './env';
import {
	authenticateMcpRequest,
	mcpAuthErrorResponse,
	protectedResourceMetadata
} from './mcp-auth';
import { exchangeCode, issueCode, registerClient, revokeConnection } from './oauth';
import { createTestDb } from './testing/db';

const ABBY = 'abby-sub';

const env = readEnv({
	ORIGIN: 'https://fitcheck.example.com/',
	OIDC_ISSUER: 'https://id.example.com/',
	OIDC_ALLOWED_SUBS: ABBY,
	MCP_API_TOKEN: 'secret-token'
});

const request = (authorization?: string) =>
	new Request('https://fitcheck.example.com/mcp', {
		method: 'POST',
		headers: authorization ? { authorization } : {}
	});

const secret = 'x'.repeat(32);
const verifier = 'v'.repeat(43);
const challenge = createHash('sha256').update(verifier).digest('base64url');

/** Runs the OAuth flow on a test database and gives the access token. */
async function connect(subject = ABBY) {
	const db = createTestDb();
	const deps = { db, secret };
	const client = await registerClient(deps, {
		client_name: 'Claude',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback']
	});
	const redirect = await issueCode(deps, subject, {
		responseType: 'code',
		clientId: client.id,
		redirectUri: client.redirectUris[0],
		codeChallenge: challenge,
		codeChallengeMethod: 'S256'
	});
	const tokens = await exchangeCode(
		deps,
		{
			grant_type: 'authorization_code',
			client_id: client.id,
			code: new URL(redirect).searchParams.get('code') ?? '',
			redirect_uri: client.redirectUris[0],
			code_verifier: verifier
		},
		() => true
	);
	return { db, token: tokens.access_token };
}

describe('MCP auth', () => {
	it('accepts the static token', async () => {
		const result = await authenticateMcpRequest(
			request('Bearer secret-token'),
			env,
			createTestDb()
		);
		expect(result).toMatchObject({ ok: true, principal: { kind: 'static' } });
	});

	it('rejects a request with no token with 401 and a resource_metadata pointer', async () => {
		const result = await authenticateMcpRequest(request(), env, createTestDb());
		expect(result).toMatchObject({ ok: false, status: 401, error: null });
		if (result.ok) throw new Error('expected a failure');
		const response = mcpAuthErrorResponse(result, env);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer resource_metadata="https://fitcheck.example.com/.well-known/oauth-protected-resource/mcp"'
		);
	});

	it('rejects a wrong token with invalid_token', async () => {
		const result = await authenticateMcpRequest(request('Bearer wrong'), env, createTestDb());
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});

	it('accepts every request with DEV_AUTH_BYPASS=1', async () => {
		const dev = readEnv({ DEV_AUTH_BYPASS: '1' });
		expect(await authenticateMcpRequest(request(), dev, createTestDb())).toMatchObject({
			ok: true,
			principal: { kind: 'dev' }
		});
	});

	it('names fitcheck itself as the authorization server of /mcp', () => {
		expect(protectedResourceMetadata(env)).toEqual({
			resource: 'https://fitcheck.example.com/mcp',
			authorization_servers: ['https://fitcheck.example.com'],
			bearer_methods_supported: ['header'],
			resource_name: 'fitcheck'
		});
	});
});

describe('MCP auth with an OAuth access token', () => {
	it('accepts a token from an approved connection', async () => {
		const { db, token } = await connect();
		expect(await authenticateMcpRequest(request(`Bearer ${token}`), env, db)).toEqual({
			ok: true,
			principal: { kind: 'oauth', subject: ABBY, clientId: 'Claude', scopes: [] }
		});
	});

	it('refuses the token once the connection is disconnected', async () => {
		const { db, token } = await connect();
		revokeConnection({ db }, 1, ABBY);
		expect(await authenticateMcpRequest(request(`Bearer ${token}`), env, db)).toMatchObject({
			ok: false,
			status: 401,
			error: 'invalid_token'
		});
	});

	it('refuses with 403 when the approving user left OIDC_ALLOWED_SUBS', async () => {
		const { db, token } = await connect('someone-else');
		expect(await authenticateMcpRequest(request(`Bearer ${token}`), env, db)).toMatchObject({
			ok: false,
			status: 403,
			error: 'insufficient_scope'
		});
	});

	it('gives the 401 header invalid_token and no token content for a bad token', async () => {
		const result = await authenticateMcpRequest(
			request('Bearer fc_not-a-token'),
			env,
			createTestDb()
		);
		if (result.ok) throw new Error('expected a failure');
		const header = mcpAuthErrorResponse(result, env).headers.get('www-authenticate') ?? '';
		expect(header).toContain('error="invalid_token"');
		expect(header).not.toContain('fc_not-a-token');
	});
});
