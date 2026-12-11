// Login for the web UI: Pocket ID (OIDC, authorization code flow with PKCE) and a session
// cookie. src/hooks.server.ts calls getSessionUser on each request.
//
// Users: the subs in OIDC_ALLOWED_SUBS are the admins. With OIDC_ALLOW_ANY_USER=1 every other
// Pocket ID user can sign in too. Each user sees only their own wardrobe. Only admins can change
// the settings (isAdmin).
//
// Work package D implements beginLogin, completeLogin, logout and the cookie check in
// getSessionUser. The function signatures are frozen.
//
// Design:
// - The session is a signed cookie (JWT, HS256, key SESSION_SECRET, made with `jose`).
//   There is no session table.
// - Cookie name: SESSION_COOKIE. httpOnly, sameSite lax, path /, secure when ORIGIN is https.
// - The OIDC callback URL is `${ORIGIN}/auth/callback`.
// - When OIDC_ALLOWED_SUBS is not empty, only those Pocket ID users can sign in.

import type { RequestEvent } from '@sveltejs/kit';
import * as client from 'openid-client';
import { jwtVerify, SignJWT } from 'jose';
import { getDb } from './db';
import { getEnv, type Env } from './env';
import { adoptUnowned } from './items';
import { getSettings } from './settings';
import { recordUser } from './users';

export const SESSION_COOKIE = 'fitcheck_session';
/** Holds the OIDC state, nonce, PKCE verifier and returnTo between /auth/login and /auth/callback. */
export const LOGIN_COOKIE = 'fitcheck_login';
/** Lifetime of a session, in seconds. */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
/** Lifetime of the login cookie, in seconds. */
export const LOGIN_MAX_AGE = 60 * 10;
export const OIDC_SCOPE = 'openid profile email';

export interface SessionUser {
	/** Pocket ID user id (the `sub` claim). "dev" with DEV_AUTH_BYPASS=1. */
	sub: string;
	name: string;
	email: string | null;
}

export const DEV_USER: SessionUser = { sub: 'dev', name: 'Dev user', email: null };

// ---- Pure helpers. They take plain values, so tests need no SvelteKit event and no network. ----

const key = (secret: string) => new TextEncoder().encode(secret);
const seconds = (clock: Date) => Math.floor(clock.getTime() / 1000);

/** Gives a safe path on this site, or "/". It refuses "//host", "/\\host" and full URLs. */
export function cleanReturnTo(value: string | null | undefined): string {
	if (!value || !value.startsWith('/')) return '/';
	if (value.startsWith('//') || value.startsWith('/\\')) return '/';
	// A control character can turn a path into something else in some browsers.
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(value)) return '/';
	return value;
}

/** Makes the signed session token (a JWT, HS256). */
export async function signSession(
	user: SessionUser,
	secret: string,
	clock: Date = new Date()
): Promise<string> {
	return new SignJWT({ name: user.name, email: user.email })
		.setProtectedHeader({ alg: 'HS256' })
		.setSubject(user.sub)
		.setIssuedAt(seconds(clock))
		.setExpirationTime(seconds(clock) + SESSION_MAX_AGE)
		.sign(key(secret));
}

/** Gives the user in a session token, or null when the token is not valid or has expired. */
export async function verifySession(
	token: string | undefined,
	secret: string | null,
	clock: Date = new Date()
): Promise<SessionUser | null> {
	if (!token || !secret) return null;
	try {
		const { payload } = await jwtVerify(token, key(secret), {
			algorithms: ['HS256'],
			currentDate: clock
		});
		if (typeof payload.sub !== 'string' || !payload.sub) return null;
		return {
			sub: payload.sub,
			name: typeof payload.name === 'string' ? payload.name : payload.sub,
			email: typeof payload.email === 'string' ? payload.email : null
		};
	} catch {
		return null;
	}
}

export interface LoginState {
	state: string;
	nonce: string;
	codeVerifier: string;
	returnTo: string;
	/** True for a login that the setup wizard started. See decideLoginAccess. */
	setup?: boolean;
}

export async function signLoginState(
	login: LoginState,
	secret: string,
	clock: Date = new Date()
): Promise<string> {
	return new SignJWT({ ...login, returnTo: cleanReturnTo(login.returnTo) })
		.setProtectedHeader({ alg: 'HS256' })
		.setIssuedAt(seconds(clock))
		.setExpirationTime(seconds(clock) + LOGIN_MAX_AGE)
		.sign(key(secret));
}

/** Gives the login state in the login cookie, or null when it is not valid or has expired. */
export async function verifyLoginState(
	token: string | undefined,
	secret: string,
	clock: Date = new Date()
): Promise<LoginState | null> {
	if (!token) return null;
	try {
		const { payload } = await jwtVerify(token, key(secret), {
			algorithms: ['HS256'],
			currentDate: clock
		});
		const { state, nonce, codeVerifier, returnTo } = payload;
		if (
			typeof state !== 'string' ||
			typeof nonce !== 'string' ||
			typeof codeVerifier !== 'string' ||
			typeof returnTo !== 'string'
		) {
			return null;
		}
		return {
			state,
			nonce,
			codeVerifier,
			returnTo: cleanReturnTo(returnTo),
			...(payload.setup === true ? { setup: true } : {})
		};
	} catch {
		return null;
	}
}

/**
 * True when `sub` is an admin: a user in OIDC_ALLOWED_SUBS, or the dev user with
 * DEV_AUTH_BYPASS=1. Admins can change the settings and run the setup wizard.
 */
export function isAdmin(sub: string, env: Pick<Env, 'devAuthBypass' | 'oidc'>): boolean {
	if (env.devAuthBypass && sub === DEV_USER.sub) return true;
	return env.oidc.allowedSubs.includes(sub);
}

/** The user who owns the items from before multi-user support, and who the static MCP token acts as. */
export function firstAdmin(env: Pick<Env, 'devAuthBypass' | 'oidc'>): string | null {
	return env.oidc.allowedSubs[0] ?? (env.devAuthBypass ? DEV_USER.sub : null);
}

/**
 * True when `sub` may sign in. An empty list lets nobody in, unless `allowAnyUser` is true
 * (OIDC_ALLOW_ANY_USER=1).
 */
export function isAllowedSub(
	sub: string,
	allowedSubs: readonly string[],
	allowAnyUser = false
): boolean {
	return allowAnyUser || allowedSubs.includes(sub);
}

/**
 * Decides if a Pocket ID user may sign in, and if the login claims the app for that user.
 * A login that the setup wizard started (`setupMode`) claims the app when OIDC_ALLOWED_SUBS is
 * not set by an env var: the server then stores `sub` as the only allowed user. Else the normal
 * allow-list check applies.
 */
export function decideLoginAccess(
	sub: string,
	env: Pick<Env, 'oidc' | 'sources'>,
	setupMode: boolean
): { allowed: boolean; claim: boolean } {
	if (setupMode && env.sources.OIDC_ALLOWED_SUBS !== 'env') return { allowed: true, claim: true };
	return {
		allowed: isAllowedSub(sub, env.oidc.allowedSubs, env.oidc.allowAnyUser),
		claim: false
	};
}

export interface OidcSettings {
	secret: string;
	issuer: string;
	clientId: string;
	clientSecret: string;
}

/** Gives the login settings, or throws an Error that names the first variable that is missing. */
export function requireOidcSettings(env: Env): OidcSettings {
	const { sessionSecret: secret, oidc } = env;
	if (!secret) throw new Error('Login is not set up: set SESSION_SECRET');
	if (!oidc.issuer) throw new Error('Login is not set up: set OIDC_ISSUER');
	if (!oidc.clientId) throw new Error('Login is not set up: set OIDC_CLIENT_ID');
	if (!oidc.clientSecret) throw new Error('Login is not set up: set OIDC_CLIENT_SECRET');
	return { secret, issuer: oidc.issuer, clientId: oidc.clientId, clientSecret: oidc.clientSecret };
}

const isHttps = (env: Env) => env.origin.startsWith('https://');

// ---- OIDC discovery, cached for the life of the process ----

let discovered: { key: string; config: Promise<client.Configuration> } | null = null;

function getConfiguration(settings: OidcSettings): Promise<client.Configuration> {
	// The secret is part of the key, so a new secret from the setup wizard takes effect at once.
	const cacheKey = `${settings.issuer}|${settings.clientId}|${settings.clientSecret}`;
	if (discovered?.key !== cacheKey) {
		const options = settings.issuer.startsWith('http://')
			? { execute: [client.allowInsecureRequests] }
			: undefined;
		const config = client.discovery(
			new URL(settings.issuer),
			settings.clientId,
			settings.clientSecret,
			undefined,
			options
		);
		// A failed discovery must not stay in the cache.
		config.catch(() => {
			if (discovered?.config === config) discovered = null;
		});
		discovered = { key: cacheKey, config };
	}
	return discovered.config;
}

// ---- The functions that the routes and the hook call ----

/**
 * Gives the signed-in user of a request, or null.
 * With DEV_AUTH_BYPASS=1 it always gives DEV_USER.
 * It does not throw for a cookie that is missing, expired or not valid: it gives null.
 */
export async function getSessionUser(event: RequestEvent): Promise<SessionUser | null> {
	const env = getEnv();
	if (env.devAuthBypass) return DEV_USER;
	const user = await verifySession(event.cookies.get(SESSION_COOKIE), env.sessionSecret);
	// Check the list again, so a user removed from OIDC_ALLOWED_SUBS loses access at once.
	if (user && !isAllowedSub(user.sub, env.oidc.allowedSubs, env.oidc.allowAnyUser)) return null;
	return user;
}

/**
 * Starts the login. Sets LOGIN_COOKIE and gives the Pocket ID URL to redirect the browser to.
 * `returnTo` is a path on this site ("/" when not safe) to open after the login.
 * `options.setup` marks a login that the setup wizard started (see decideLoginAccess). Only the
 * wizard sets it, after its own access check. The signed login state carries it.
 * With DEV_AUTH_BYPASS=1 it gives the return path and does not call Pocket ID.
 */
export async function beginLogin(
	event: RequestEvent,
	returnTo: string,
	options: { setup?: boolean } = {}
): Promise<URL> {
	const env = getEnv();
	const safeReturnTo = cleanReturnTo(returnTo);
	if (env.devAuthBypass) return new URL(safeReturnTo, env.origin);

	const settings = requireOidcSettings(env);
	const config = await getConfiguration(settings).catch(() => {
		throw new Error(`Could not reach Pocket ID at ${settings.issuer}. Check OIDC_ISSUER.`);
	});
	const login: LoginState = {
		state: client.randomState(),
		nonce: client.randomNonce(),
		codeVerifier: client.randomPKCECodeVerifier(),
		returnTo: safeReturnTo,
		...(options.setup ? { setup: true } : {})
	};
	event.cookies.set(LOGIN_COOKIE, await signLoginState(login, settings.secret), {
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps(env),
		path: '/auth',
		maxAge: LOGIN_MAX_AGE
	});
	return client.buildAuthorizationUrl(config, {
		redirect_uri: `${env.origin}/auth/callback`,
		scope: OIDC_SCOPE,
		state: login.state,
		nonce: login.nonce,
		code_challenge: await client.calculatePKCECodeChallenge(login.codeVerifier),
		code_challenge_method: 'S256'
	});
}

/**
 * Finishes the login on /auth/callback: checks state and nonce, exchanges the code, checks
 * OIDC_ALLOWED_SUBS (or claims the app, see decideLoginAccess), sets SESSION_COOKIE and clears
 * LOGIN_COOKIE.
 * Gives the path to redirect to. Throws an Error with a plain message when the login fails.
 */
export async function completeLogin(event: RequestEvent): Promise<{ returnTo: string }> {
	const env = getEnv();
	if (env.devAuthBypass) return { returnTo: '/' };

	const settings = requireOidcSettings(env);
	const login = await verifyLoginState(event.cookies.get(LOGIN_COOKIE), settings.secret);
	event.cookies.delete(LOGIN_COOKIE, { path: '/auth' });
	if (!login) throw new Error('The login took too long or did not start here.');

	const config = await getConfiguration(settings).catch(() => {
		throw new Error(`Could not reach Pocket ID at ${settings.issuer}. Check OIDC_ISSUER.`);
	});
	// Behind a proxy, the request URL may not match the public origin. Use the public one.
	const currentUrl = new URL(`${event.url.pathname}${event.url.search}`, env.origin);
	let claims;
	try {
		const tokens = await client.authorizationCodeGrant(config, currentUrl, {
			pkceCodeVerifier: login.codeVerifier,
			expectedState: login.state,
			expectedNonce: login.nonce,
			idTokenExpected: true
		});
		claims = tokens.claims();
	} catch {
		throw new Error('Pocket ID did not accept the login.');
	}
	if (!claims?.sub) throw new Error('Pocket ID did not send a user id.');
	const access = decideLoginAccess(claims.sub, env, login.setup === true);
	if (!access.allowed) throw new Error('This Pocket ID user may not use fitcheck.');
	if (access.claim) getSettings().set({ OIDC_ALLOWED_SUBS: claims.sub });

	const str = (value: unknown) => (typeof value === 'string' && value ? value : null);
	const user: SessionUser = {
		sub: claims.sub,
		name: str(claims.name) ?? str(claims.preferred_username) ?? str(claims.email) ?? claims.sub,
		email: str(claims.email)
	};
	const db = getDb();
	recordUser(db, { id: user.sub, name: user.name, email: user.email });
	// The items from before multi-user support go to the first admin, when no owner was known at migration.
	if (firstAdmin(getEnv()) === user.sub) adoptUnowned(db, user.sub);
	event.cookies.set(SESSION_COOKIE, await signSession(user, settings.secret), {
		httpOnly: true,
		sameSite: 'lax',
		secure: isHttps(env),
		path: '/',
		maxAge: SESSION_MAX_AGE
	});
	return { returnTo: login.returnTo };
}

/** Clears SESSION_COOKIE. */
// eslint-disable-next-line @typescript-eslint/require-await
export async function logout(event: RequestEvent): Promise<void> {
	event.cookies.delete(SESSION_COOKIE, { path: '/' });
}

/**
 * True when a path needs no session. The MCP endpoint has its own auth (mcp-auth.ts). The OAuth
 * registration and token endpoints are called by the MCP client, not the browser (oauth.ts).
 * /oauth/authorize is not here: the owner must be signed in to approve a client.
 * hooks.server.ts uses this list.
 */
export function isPublicPath(pathname: string): boolean {
	return (
		pathname === '/mcp' ||
		pathname === '/oauth/register' ||
		pathname === '/oauth/token' ||
		pathname === '/healthz' ||
		pathname.startsWith('/auth/') ||
		pathname.startsWith('/.well-known/') ||
		pathname === '/manifest.webmanifest' ||
		pathname === '/service-worker.js' ||
		pathname === '/robots.txt' ||
		pathname === '/favicon.ico' ||
		pathname.startsWith('/icons/')
	);
}
