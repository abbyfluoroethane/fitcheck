// Request gate. Architect-owned: work packages do not change this file.
//
// - handle first refuses cross-site form posts (csrf.ts). SvelteKit's own check is off.
// - init: opens the database, applies the migrations and starts the setup (setup.ts).
// - handle: before setup is complete, only the setup wizard and a few open paths work
//   (setupGate). The wizard needs the setup token, its proof cookie or an owner session.
//   After setup, every path needs a session, except the public paths (isPublicPath).
//   /mcp does its own auth in its route.

import { redirect, type RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { firstAdmin, getSessionUser, isPublicPath } from '#lib/server/auth.ts';
import { isCrossSiteForm } from '#lib/server/csrf.ts';
import { getEnv } from '#lib/server/env.ts';
import { getDb } from '#lib/server/db/index.ts';
import { adoptUnowned } from '#lib/server/items.ts';
import { getSettings, SETUP_TOKEN_HASH } from '#lib/server/settings.ts';
import {
	SETUP_COOKIE,
	isSetupComplete,
	isSetupPath,
	setupCookieOptions,
	setupGate,
	signSetupProof,
	startSetup,
	verifySetupProof,
	verifySetupToken
} from '#lib/server/setup.ts';

export const init: ServerInit = () => {
	const db = getDb();
	startSetup({ store: getSettings(), source: process.env });
	// Items from before multi-user support with no owner go to the first admin (see the 0005 migration).
	const admin = firstAdmin(getEnv());
	if (admin) adoptUnowned(db, admin);
};

/** The wizard before setup is complete: token link, then proof cookie, then owner session. */
async function setupAccess(event: RequestEvent, resolve: Parameters<Handle>[0]['resolve']) {
	const env = getEnv();
	const tokenHash = getSettings().get(SETUP_TOKEN_HASH);
	const token = event.url.searchParams.get('token');
	if (token !== null) {
		if (verifySetupToken(token, tokenHash) && tokenHash && env.sessionSecret) {
			event.cookies.set(
				SETUP_COOKIE,
				await signSetupProof(tokenHash, env.sessionSecret),
				setupCookieOptions(env)
			);
			redirect(303, '/setup');
		}
		return locked(event, resolve);
	}
	const proof = event.cookies.get(SETUP_COOKIE);
	const user = await getSessionUser(event);
	event.locals.user = user;
	if (user || (await verifySetupProof(proof, tokenHash, env.sessionSecret))) {
		return resolve(event);
	}
	return locked(event, resolve);
}

/** The "find the link" page for GET, and 403 for other methods. */
async function locked(event: RequestEvent, resolve: Parameters<Handle>[0]['resolve']) {
	event.locals.user = null;
	if (event.request.method !== 'GET' || event.isDataRequest) {
		return new Response('Open the setup link from the server log first.', { status: 403 });
	}
	event.locals.setupLocked = true;
	const response = await resolve(event);
	return new Response(response.body, { status: 403, headers: response.headers });
}

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname, search } = event.url;
	const env = getEnv();
	if (isCrossSiteForm(event.request, pathname, env.origin)) {
		return new Response(`Cross-site ${event.request.method} form submissions are forbidden`, {
			status: 403
		});
	}
	const complete = isSetupComplete(getSettings());
	event.locals.setupComplete = complete;
	event.locals.setupLocked = false;

	const decision = setupGate(pathname, event.request.method, {
		complete,
		devAuthBypass: env.devAuthBypass
	});
	if (decision === 'setup') return setupAccess(event, resolve);
	if (decision === 'redirect' && !event.isDataRequest) redirect(303, '/setup');
	if (decision === 'redirect' || decision === 'unavailable') {
		return new Response('fitcheck is not set up yet. Open /setup.', { status: 503 });
	}
	// After setup, the setup page never takes a token. Drop it from the address.
	if (complete && isSetupPath(pathname) && event.url.searchParams.has('token')) {
		redirect(303, '/setup');
	}

	// Static files and the other open paths need no session before setup.
	if (!complete && !env.devAuthBypass && !isPublicPath(pathname)) {
		event.locals.user = null;
		return resolve(event);
	}

	if (isPublicPath(pathname)) {
		event.locals.user = null;
		return resolve(event);
	}
	const user = await getSessionUser(event);
	if (!user) {
		if (event.request.method !== 'GET' || event.isDataRequest) {
			return new Response('Sign in first', { status: 401 });
		}
		redirect(303, `/auth/login?returnTo=${encodeURIComponent(pathname + search)}`);
	}
	event.locals.user = user;
	return resolve(event);
};
