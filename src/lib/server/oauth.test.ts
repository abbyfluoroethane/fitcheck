import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
	ACCESS_TOKEN_LIFETIME_MS,
	authorizationServerMetadata,
	checkAuthorizeRequest,
	errorRedirect,
	exchangeCode,
	findGrant,
	issueCode,
	listConnections,
	OAuthError,
	readClient,
	refresh,
	registerClient,
	requestProblem,
	resetSpentCodesForTests,
	revokeConnection,
	type AuthorizeRequest,
	type OAuthDeps
} from './oauth';
import { createTestDb } from './testing/db';

const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const verifier = 'v'.repeat(43);
const challenge = createHash('sha256').update(verifier).digest('base64url');
const allowAll = () => true;

let clock: Date;
let deps: OAuthDeps;

beforeEach(() => {
	resetSpentCodesForTests();
	clock = new Date('2026-12-08T12:00:00.000Z');
	deps = { db: createTestDb(), secret: 's'.repeat(32), clock: () => clock };
});

const advance = (ms: number) => (clock = new Date(clock.getTime() + ms));

async function claude() {
	return registerClient(deps, { client_name: 'Claude', redirect_uris: [CALLBACK] });
}

function authorizeRequest(
	clientId: string,
	extra: Partial<AuthorizeRequest> = {}
): AuthorizeRequest {
	return {
		responseType: 'code',
		clientId,
		redirectUri: CALLBACK,
		codeChallenge: challenge,
		codeChallengeMethod: 'S256',
		state: 'st',
		...extra
	};
}

async function codeFor(clientId: string, subject = 'abby') {
	const url = new URL(await issueCode(deps, subject, authorizeRequest(clientId)));
	return url.searchParams.get('code') ?? '';
}

const codeForm = (clientId: string, code: string, extra: Record<string, string> = {}) => ({
	grant_type: 'authorization_code',
	client_id: clientId,
	code,
	redirect_uri: CALLBACK,
	code_verifier: verifier,
	...extra
});

async function rejects(promise: Promise<unknown>, code: string) {
	const error: unknown = await promise.then(
		() => null,
		(e: unknown) => e
	);
	expect(error).toBeInstanceOf(OAuthError);
	expect((error as OAuthError).code).toBe(code);
}

describe('client registration', () => {
	it('gives a client id that holds the name and redirect URIs', async () => {
		const client = await claude();
		expect(await readClient(deps, client.id)).toEqual({
			id: client.id,
			name: 'Claude',
			redirectUris: [CALLBACK]
		});
	});

	it('accepts http only on loopback, for a CLI listener', async () => {
		await expect(
			registerClient(deps, { redirect_uris: ['http://127.0.0.1:3333/callback'] })
		).resolves.toBeTruthy();
		await rejects(
			registerClient(deps, { redirect_uris: ['http://evil.example.com/cb'] }),
			'invalid_redirect_uri'
		);
	});

	it('refuses a confidential client', async () => {
		await rejects(
			registerClient(deps, {
				redirect_uris: [CALLBACK],
				token_endpoint_auth_method: 'client_secret_basic'
			}),
			'invalid_client_metadata'
		);
	});

	it('does not accept a client id signed with another secret', async () => {
		const client = await claude();
		expect(await readClient({ ...deps, secret: 'o'.repeat(32) }, client.id)).toBeNull();
	});
});

describe('authorization request', () => {
	it('refuses an unregistered redirect URI without redirecting', async () => {
		const client = await claude();
		await rejects(
			checkAuthorizeRequest(
				deps,
				authorizeRequest(client.id, { redirectUri: 'https://evil.example.com/cb' })
			),
			'invalid_request'
		);
	});

	it('requires PKCE with S256', () => {
		expect(requestProblem(authorizeRequest('c', { codeChallengeMethod: 'plain' }))).toBe(
			'invalid_request'
		);
		expect(requestProblem(authorizeRequest('c', { responseType: 'token' }))).toBe(
			'unsupported_response_type'
		);
		expect(requestProblem(authorizeRequest('c'))).toBeNull();
	});

	it('sends a denial back to the client with the state', () => {
		const url = new URL(errorRedirect(authorizeRequest('c'), 'access_denied', 'no'));
		expect(url.origin + url.pathname).toBe(CALLBACK);
		expect(url.searchParams.get('error')).toBe('access_denied');
		expect(url.searchParams.get('state')).toBe('st');
	});
});

describe('code exchange', () => {
	it('gives tokens and records one connection', async () => {
		const client = await claude();
		const tokens = await exchangeCode(
			deps,
			codeForm(client.id, await codeFor(client.id)),
			allowAll
		);
		expect(tokens).toMatchObject({
			token_type: 'Bearer',
			expires_in: ACCESS_TOKEN_LIFETIME_MS / 1000
		});
		expect(tokens.access_token.startsWith('fc_')).toBe(true);
		expect(listConnections(deps, 'abby')).toEqual([
			{
				id: 1,
				clientName: 'Claude',
				redirectHost: 'claude.ai',
				createdAt: clock.toISOString(),
				lastUsedAt: null
			}
		]);
	});

	it('stores only the hash of the access token', async () => {
		const client = await claude();
		const tokens = await exchangeCode(
			deps,
			codeForm(client.id, await codeFor(client.id)),
			allowAll
		);
		const row = findGrant(deps, tokens.access_token);
		expect(row?.tokenHash).not.toContain(tokens.access_token);
		expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
	});

	it('uses a code one time only', async () => {
		const client = await claude();
		const code = await codeFor(client.id);
		await exchangeCode(deps, codeForm(client.id, code), allowAll);
		await rejects(exchangeCode(deps, codeForm(client.id, code), allowAll), 'invalid_grant');
	});

	it('refuses a wrong code verifier', async () => {
		const client = await claude();
		const form = codeForm(client.id, await codeFor(client.id), { code_verifier: 'w'.repeat(43) });
		await rejects(exchangeCode(deps, form, allowAll), 'invalid_grant');
	});

	it('refuses a code after 60 seconds', async () => {
		const client = await claude();
		const code = await codeFor(client.id);
		advance(61_000);
		await rejects(exchangeCode(deps, codeForm(client.id, code), allowAll), 'invalid_grant');
	});

	it('refuses a code issued to another client', async () => {
		const client = await claude();
		const other = await registerClient(deps, { client_name: 'Other', redirect_uris: [CALLBACK] });
		await rejects(
			exchangeCode(deps, codeForm(other.id, await codeFor(client.id)), allowAll),
			'invalid_grant'
		);
	});

	it('gives no token to a user who may no longer use fitcheck', async () => {
		const client = await claude();
		await rejects(
			exchangeCode(deps, codeForm(client.id, await codeFor(client.id)), () => false),
			'invalid_grant'
		);
	});
});

describe('refresh', () => {
	async function connected() {
		const client = await claude();
		const tokens = await exchangeCode(
			deps,
			codeForm(client.id, await codeFor(client.id)),
			allowAll
		);
		return { client, tokens };
	}
	const refreshForm = (clientId: string, token: string) => ({
		grant_type: 'refresh_token',
		client_id: clientId,
		refresh_token: token
	});

	it('replaces the access token on the same connection', async () => {
		const { client, tokens } = await connected();
		const next = await refresh(deps, refreshForm(client.id, tokens.refresh_token), allowAll);
		expect(next.access_token).not.toBe(tokens.access_token);
		expect(findGrant(deps, tokens.access_token)).toBeNull();
		expect(findGrant(deps, next.access_token)?.id).toBe(1);
		expect(listConnections(deps, 'abby')).toHaveLength(1);
	});

	it('refuses a refresh token from before the last refresh', async () => {
		const { client, tokens } = await connected();
		await refresh(deps, refreshForm(client.id, tokens.refresh_token), allowAll);
		await rejects(
			refresh(deps, refreshForm(client.id, tokens.refresh_token), allowAll),
			'invalid_grant'
		);
	});

	it('refuses a refresh after a disconnect', async () => {
		const { client, tokens } = await connected();
		expect(revokeConnection(deps, 1, 'abby')).toBe(true);
		await rejects(
			refresh(deps, refreshForm(client.id, tokens.refresh_token), allowAll),
			'invalid_grant'
		);
		expect(listConnections(deps, 'abby')).toEqual([]);
	});
});

describe('access token check', () => {
	it('refuses an expired access token', async () => {
		const client = await claude();
		const tokens = await exchangeCode(
			deps,
			codeForm(client.id, await codeFor(client.id)),
			allowAll
		);
		advance(ACCESS_TOKEN_LIFETIME_MS);
		expect(findGrant(deps, tokens.access_token)).toBeNull();
	});

	it('notes when a connection was last used', async () => {
		const client = await claude();
		const tokens = await exchangeCode(
			deps,
			codeForm(client.id, await codeFor(client.id)),
			allowAll
		);
		advance(5 * 60_000);
		findGrant(deps, tokens.access_token);
		expect(listConnections(deps, 'abby')[0].lastUsedAt).toBe(clock.toISOString());
	});
});

describe('metadata', () => {
	it('lists the endpoints, public clients and S256', () => {
		expect(authorizationServerMetadata('https://f.example.com')).toMatchObject({
			issuer: 'https://f.example.com',
			authorization_endpoint: 'https://f.example.com/oauth/authorize',
			token_endpoint: 'https://f.example.com/oauth/token',
			registration_endpoint: 'https://f.example.com/oauth/register',
			grant_types_supported: ['authorization_code', 'refresh_token'],
			code_challenge_methods_supported: ['S256'],
			token_endpoint_auth_methods_supported: ['none']
		});
	});
});
