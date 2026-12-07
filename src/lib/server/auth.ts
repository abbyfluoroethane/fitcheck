// Login for the web UI: Pocket ID (OIDC, authorization code flow with PKCE) and a session
// cookie. One user. src/hooks.server.ts calls getSessionUser on each request.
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
import { getEnv } from './env';
import { NotImplementedError } from './errors';

export const SESSION_COOKIE = 'fitcheck_session';
/** Holds the OIDC state, nonce, PKCE verifier and returnTo between /auth/login and /auth/callback. */
export const LOGIN_COOKIE = 'fitcheck_login';
/** Lifetime of a session, in seconds. */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export interface SessionUser {
	/** Pocket ID user id (the `sub` claim). "dev" with DEV_AUTH_BYPASS=1. */
	sub: string;
	name: string;
	email: string | null;
}

export const DEV_USER: SessionUser = { sub: 'dev', name: 'Dev user', email: null };

/**
 * Gives the signed-in user of a request, or null.
 * With DEV_AUTH_BYPASS=1 it always gives DEV_USER.
 * It does not throw for a cookie that is missing, expired or not valid: it gives null.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/require-await
export async function getSessionUser(event: RequestEvent): Promise<SessionUser | null> {
	if (getEnv().devAuthBypass) return DEV_USER;
	// Work package D: read SESSION_COOKIE from event.cookies and verify it.
	return null;
}

/**
 * Starts the login. Sets LOGIN_COOKIE and gives the Pocket ID URL to redirect the browser to.
 * `returnTo` is a path on this site ("/" when not safe) to open after the login.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/require-await
export async function beginLogin(event: RequestEvent, returnTo: string): Promise<URL> {
	throw new NotImplementedError('auth.beginLogin');
}

/**
 * Finishes the login on /auth/callback: checks state and nonce, exchanges the code, checks
 * OIDC_ALLOWED_SUBS, sets SESSION_COOKIE and clears LOGIN_COOKIE.
 * Gives the path to redirect to. Throws an Error with a plain message when the login fails.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/require-await
export async function completeLogin(event: RequestEvent): Promise<{ returnTo: string }> {
	throw new NotImplementedError('auth.completeLogin');
}

/** Clears SESSION_COOKIE. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/require-await
export async function logout(event: RequestEvent): Promise<void> {
	throw new NotImplementedError('auth.logout');
}

/**
 * True when a path needs no session. The MCP endpoint has its own auth (mcp-auth.ts).
 * hooks.server.ts uses this list. Frozen: ask the architect before you add a public path.
 */
export function isPublicPath(pathname: string): boolean {
	return (
		pathname === '/mcp' ||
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
