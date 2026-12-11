// OAuth 2.1 for MCP clients, as the MCP authorization spec asks: dynamic client registration,
// the authorization code grant with PKCE S256, and refresh tokens. fitcheck is both the
// authorization server and the resource server. Pocket ID stays the login of the web UI: the
// owner signs in there, then approves the client on /oauth/authorize. See docs/mcp-auth.md.
//
// Nothing is stored for clients or codes:
// - A client id is a signed payload that holds the client's name and redirect URIs.
// - A code is a signed payload that lives 60 seconds. A process-local map makes it single use;
//   fitcheck runs as one process.
// - A connection is one `mcp_grant` row. A refresh replaces the row's token hash, so Settings
//   shows one row per connected client, and revoking the row ends the connection.
// - A refresh token is a signed payload bound to the row and to its current hash. A refresh or a
//   revoke makes every earlier refresh token fail.
//
// The payloads are HS256 JWTs. Their key is derived from SESSION_SECRET, so a session cookie and
// an OAuth payload can never stand in for each other.

import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { jwtVerify, SignJWT } from 'jose';
import { isAllowedSub } from './auth';
import { getDb, type Db } from './db';
import { mcpGrant, type McpGrantRow } from './db/schema';
import { getEnv } from './env';

export const ACCESS_TOKEN_LIFETIME_MS = 24 * 3600 * 1000;
export const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 3600 * 1000;
const CODE_LIFETIME_MS = 60 * 1000;
const CLIENT_LIFETIME_MS = 10 * 365 * 24 * 3600 * 1000;
const MAX_REDIRECT_URIS = 10;
/** last_used_at is written at most this often per connection. */
const LAST_USED_RESOLUTION_MS = 60 * 1000;
/** Prefix of an access token. It makes a leaked token easy to recognize. */
export const ACCESS_TOKEN_PREFIX = 'fc_';

/** An RFC 6749 error: `code` is the wire error, `status` the HTTP status. */
export class OAuthError extends Error {
	constructor(
		readonly code: string,
		message: string,
		readonly status = 400
	) {
		super(message);
	}
}

export interface OAuthDeps {
	db: Db;
	/** SESSION_SECRET. */
	secret: string;
	clock?: () => Date;
}

export interface OAuthClient {
	id: string;
	name: string;
	redirectUris: string[];
}

export interface AuthorizeRequest {
	responseType: string;
	clientId: string;
	redirectUri: string;
	codeChallenge: string;
	codeChallengeMethod: string;
	state?: string;
}

export interface TokenResponse {
	access_token: string;
	token_type: 'Bearer';
	expires_in: number;
	refresh_token: string;
}

const now = (deps: OAuthDeps) => deps.clock?.() ?? new Date();
const iso = (date: Date) => date.toISOString();
const later = (deps: OAuthDeps, ms: number) => new Date(now(deps).getTime() + ms);
const digest = (value: string) => createHash('sha256').update(value).digest('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// ---- Signed payloads ----

const signingKey = (secret: string) =>
	createHash('sha256').update(`fitcheck-oauth\0${secret}`).digest();

type Payload = Record<string, unknown> & { kind: string };

async function sign(deps: OAuthDeps, payload: Payload, lifetimeMs: number): Promise<string> {
	const seconds = Math.floor(now(deps).getTime() / 1000);
	return new SignJWT(payload)
		.setProtectedHeader({ alg: 'HS256' })
		.setIssuedAt(seconds)
		.setExpirationTime(seconds + Math.floor(lifetimeMs / 1000))
		.sign(signingKey(deps.secret));
}

async function verify(deps: OAuthDeps, token: string | null | undefined, kind: string) {
	if (!token) return null;
	try {
		const { payload } = await jwtVerify(token, signingKey(deps.secret), {
			algorithms: ['HS256'],
			currentDate: now(deps)
		});
		return payload.kind === kind ? payload : null;
	} catch {
		return null;
	}
}

// ---- Clients ----

const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/;

/** https anywhere, or http on loopback (a CLI's local listener). No fragments, no credentials. */
function redirectAllowed(raw: string): boolean {
	if (raw.length > 500) return false;
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return false;
	}
	if (url.hash || url.username || url.password) return false;
	return url.protocol === 'https:' || LOOPBACK.test(raw);
}

/** Dynamic client registration (RFC 7591). Public clients only. */
export async function registerClient(deps: OAuthDeps, body: unknown): Promise<OAuthClient> {
	const b = (body ?? {}) as Record<string, unknown>;
	const uris = b.redirect_uris;
	if (!Array.isArray(uris) || uris.length === 0 || uris.length > MAX_REDIRECT_URIS) {
		throw new OAuthError('invalid_redirect_uri', `Give 1 to ${MAX_REDIRECT_URIS} redirect URIs.`);
	}
	for (const uri of uris) {
		if (typeof uri !== 'string' || !redirectAllowed(uri)) {
			throw new OAuthError(
				'invalid_redirect_uri',
				'A redirect URI must use https, or http on localhost.'
			);
		}
	}
	const method = b.token_endpoint_auth_method;
	if (method !== undefined && method !== 'none') {
		throw new OAuthError(
			'invalid_client_metadata',
			'Only public clients (token_endpoint_auth_method none) are supported.'
		);
	}
	const name =
		typeof b.client_name === 'string' && b.client_name.trim()
			? b.client_name.trim().slice(0, 80)
			: 'MCP client';
	const id = await sign(deps, { kind: 'oauth-client', n: name, r: uris }, CLIENT_LIFETIME_MS);
	return { id, name, redirectUris: uris as string[] };
}

export async function readClient(
	deps: OAuthDeps,
	clientId: string | null | undefined
): Promise<OAuthClient | null> {
	const p = await verify(deps, clientId, 'oauth-client');
	if (!p || typeof p.n !== 'string' || !Array.isArray(p.r)) return null;
	return { id: clientId!, name: p.n, redirectUris: p.r as string[] };
}

// ---- Authorization ----

/**
 * Checks an authorization request. A bad client or redirect URI must never redirect (the
 * redirect could go anywhere), so those throw. Everything else goes back to the client.
 */
export async function checkAuthorizeRequest(
	deps: OAuthDeps,
	r: AuthorizeRequest
): Promise<OAuthClient> {
	const client = await readClient(deps, r.clientId);
	if (!client) throw new OAuthError('invalid_client', 'Unknown client. Connect the client again.');
	if (!client.redirectUris.includes(r.redirectUri)) {
		throw new OAuthError('invalid_request', 'The redirect URI is not registered for this client.');
	}
	return client;
}

/** The request problem that goes back to the client, or null. */
export function requestProblem(r: AuthorizeRequest): string | null {
	if (r.responseType !== 'code') return 'unsupported_response_type';
	if (r.codeChallengeMethod !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(r.codeChallenge)) {
		return 'invalid_request';
	}
	return null;
}

/** Where a refusal goes: the client's redirect URI with an error. */
export function errorRedirect(r: AuthorizeRequest, error: string, description: string): string {
	const url = new URL(r.redirectUri);
	url.searchParams.set('error', error);
	url.searchParams.set('error_description', description);
	if (r.state) url.searchParams.set('state', r.state);
	return url.toString();
}

/**
 * The owner approved: gives the redirect with a single-use code bound to the user, the client,
 * the redirect URI and the PKCE challenge.
 */
export async function issueCode(
	deps: OAuthDeps,
	subject: string,
	r: AuthorizeRequest
): Promise<string> {
	const code = await sign(
		deps,
		{
			kind: 'oauth-code',
			sub: subject,
			cid: digest(r.clientId),
			ru: r.redirectUri,
			cc: r.codeChallenge,
			jti: randomUUID()
		},
		CODE_LIFETIME_MS
	);
	const url = new URL(r.redirectUri);
	url.searchParams.set('code', code);
	if (r.state) url.searchParams.set('state', r.state);
	return url.toString();
}

const usedCodes = new Map<string, number>();

function spendCode(deps: OAuthDeps, jti: string): boolean {
	const t = now(deps).getTime();
	for (const [key, expires] of usedCodes) if (expires < t) usedCodes.delete(key);
	if (usedCodes.has(jti)) return false;
	usedCodes.set(jti, t + CODE_LIFETIME_MS);
	return true;
}

// ---- Tokens ----

const newAccessToken = () => ACCESS_TOKEN_PREFIX + randomBytes(32).toString('base64url');

async function respond(
	deps: OAuthDeps,
	raw: string,
	row: { id: number; tokenHash: string },
	clientId: string
): Promise<TokenResponse> {
	return {
		access_token: raw,
		token_type: 'Bearer',
		expires_in: ACCESS_TOKEN_LIFETIME_MS / 1000,
		refresh_token: await sign(
			deps,
			{ kind: 'oauth-refresh', tid: row.id, h: row.tokenHash.slice(0, 32), cid: digest(clientId) },
			REFRESH_TOKEN_LIFETIME_MS
		)
	};
}

type Form = Record<string, string | undefined>;

/**
 * The authorization_code grant. `isAllowed` checks the user again, so a user removed from
 * OIDC_ALLOWED_SUBS since the approval gets no token.
 */
export async function exchangeCode(
	deps: OAuthDeps,
	form: Form,
	isAllowed: (subject: string) => boolean
): Promise<TokenResponse> {
	const client = await readClient(deps, form.client_id);
	if (!client) throw new OAuthError('invalid_client', 'Unknown client.', 401);
	const p = await verify(deps, form.code, 'oauth-code');
	if (!p || p.cid !== digest(client.id) || typeof p.sub !== 'string') {
		throw new OAuthError('invalid_grant', 'The code is not valid or has expired.');
	}
	if (p.ru !== form.redirect_uri) {
		throw new OAuthError('invalid_grant', 'The redirect URI does not match the code.');
	}
	if (!form.code_verifier || digest(form.code_verifier) !== p.cc) {
		throw new OAuthError('invalid_grant', 'The code verifier does not match the code challenge.');
	}
	if (!spendCode(deps, String(p.jti))) {
		throw new OAuthError('invalid_grant', 'The code was already used.');
	}
	if (!isAllowed(p.sub)) throw new OAuthError('invalid_grant', 'This user may not use fitcheck.');
	const raw = newAccessToken();
	const row = deps.db
		.insert(mcpGrant)
		.values({
			clientName: client.name,
			redirectUri: String(p.ru),
			subject: p.sub,
			tokenHash: hashToken(raw),
			expiresAt: iso(later(deps, ACCESS_TOKEN_LIFETIME_MS)),
			createdAt: iso(now(deps))
		})
		.returning()
		.get();
	return respond(deps, raw, row, client.id);
}

/** The refresh_token grant. It replaces the access token and the refresh token. */
export async function refresh(
	deps: OAuthDeps,
	form: Form,
	isAllowed: (subject: string) => boolean
): Promise<TokenResponse> {
	const client = await readClient(deps, form.client_id);
	if (!client) throw new OAuthError('invalid_client', 'Unknown client.', 401);
	const p = await verify(deps, form.refresh_token, 'oauth-refresh');
	if (!p || p.cid !== digest(client.id)) {
		throw new OAuthError('invalid_grant', 'The refresh token is not valid or has expired.');
	}
	const row = deps.db
		.select()
		.from(mcpGrant)
		.where(eq(mcpGrant.id, Number(p.tid)))
		.get();
	// A revoked connection, or a refresh token from before the last refresh.
	if (!row || row.revokedAt || !sameText(row.tokenHash.slice(0, 32), String(p.h))) {
		throw new OAuthError('invalid_grant', 'The refresh token is not valid or has expired.');
	}
	if (!isAllowed(row.subject)) {
		throw new OAuthError('invalid_grant', 'This user may not use fitcheck.');
	}
	const raw = newAccessToken();
	const next = deps.db
		.update(mcpGrant)
		.set({
			tokenHash: hashToken(raw),
			expiresAt: iso(later(deps, ACCESS_TOKEN_LIFETIME_MS))
		})
		.where(eq(mcpGrant.id, row.id))
		.returning()
		.get();
	return respond(deps, raw, next, client.id);
}

function sameText(a: string, b: string): boolean {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

// ---- The resource side and Settings ----

/**
 * The live connection of an access token, or null when the token is unknown, expired or
 * revoked. Notes when the connection was last used.
 */
export function findGrant(deps: Omit<OAuthDeps, 'secret'>, token: string): McpGrantRow | null {
	if (!token.startsWith(ACCESS_TOKEN_PREFIX)) return null;
	const row = deps.db
		.select()
		.from(mcpGrant)
		.where(and(eq(mcpGrant.tokenHash, hashToken(token)), isNull(mcpGrant.revokedAt)))
		.get();
	const t = deps.clock?.() ?? new Date();
	if (!row || row.expiresAt <= iso(t)) return null;
	const last = row.lastUsedAt ? Date.parse(row.lastUsedAt) : 0;
	if (t.getTime() - last >= LAST_USED_RESOLUTION_MS) {
		deps.db
			.update(mcpGrant)
			.set({ lastUsedAt: iso(t) })
			.where(eq(mcpGrant.id, row.id))
			.run();
	}
	return row;
}

export interface McpConnection {
	id: number;
	clientName: string;
	/** The host of the redirect URI, for example claude.ai or localhost. */
	redirectHost: string;
	createdAt: string;
	lastUsedAt: string | null;
}

/** The connections of one user (the `sub` who approved them) that are not revoked, newest first. */
export function listConnections(deps: Omit<OAuthDeps, 'secret'>, subject: string): McpConnection[] {
	return deps.db
		.select()
		.from(mcpGrant)
		.where(and(isNull(mcpGrant.revokedAt), eq(mcpGrant.subject, subject)))
		.orderBy(desc(mcpGrant.id))
		.all()
		.map((row) => ({
			id: row.id,
			clientName: row.clientName,
			redirectHost: hostOf(row.redirectUri),
			createdAt: row.createdAt,
			lastUsedAt: row.lastUsedAt
		}));
}

function hostOf(uri: string): string {
	try {
		return new URL(uri).hostname;
	} catch {
		return uri;
	}
}

/**
 * Ends a connection of one user: its access token and refresh token stop working at once.
 * False when the connection is unknown, revoked already, or belongs to another user.
 */
export function revokeConnection(
	deps: Omit<OAuthDeps, 'secret'>,
	id: number,
	subject: string
): boolean {
	const t = deps.clock?.() ?? new Date();
	const result = deps.db
		.update(mcpGrant)
		.set({ revokedAt: iso(t) })
		.where(and(eq(mcpGrant.id, id), eq(mcpGrant.subject, subject), isNull(mcpGrant.revokedAt)))
		.run();
	return result.changes > 0;
}

/** The authorization server metadata (RFC 8414). */
export function authorizationServerMetadata(origin: string): Record<string, unknown> {
	return {
		issuer: origin,
		authorization_endpoint: `${origin}/oauth/authorize`,
		token_endpoint: `${origin}/oauth/token`,
		registration_endpoint: `${origin}/oauth/register`,
		response_types_supported: ['code'],
		grant_types_supported: ['authorization_code', 'refresh_token'],
		code_challenge_methods_supported: ['S256'],
		token_endpoint_auth_methods_supported: ['none']
	};
}

/** The deps of this process. Throws an OAuthError when SESSION_SECRET is not set yet. */
export function getOAuthDeps(): OAuthDeps {
	const secret = getEnv().sessionSecret;
	if (!secret) {
		throw new OAuthError(
			'server_error',
			'fitcheck is not set up yet: SESSION_SECRET is missing.',
			503
		);
	}
	return { db: getDb(), secret };
}

/** True when the Pocket ID user may still use fitcheck. */
export function isAllowedNow(subject: string): boolean {
	const { oidc } = getEnv();
	return isAllowedSub(subject, oidc.allowedSubs, oidc.allowAnyUser);
}

/** For tests only: forgets the spent codes. */
export function resetSpentCodesForTests(): void {
	usedCodes.clear();
}
