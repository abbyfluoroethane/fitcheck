// First-time setup: the setup token, the proof cookie, the request gate, and the start and end
// of the setup. The wizard itself is src/routes/setup/.
//
// Before setup is complete there is no login. So the server makes a random setup token at each
// start, keeps only its SHA-256 hash, and prints the link with the token one time in the log.
// The link sets SETUP_COOKIE, a signed proof that is bound to the hash of the current token.
// When setup is complete, the hash is deleted, so no token and no proof works again.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import {
	SECRET_SETTING_KEYS,
	SETTING_KEYS,
	readEnv,
	type Env,
	type SettingKey,
	type SettingSource
} from './env';
import { SETUP_COMPLETED_AT, SETUP_TOKEN_HASH, type SettingsStore } from './settings';

/** Holds the signed proof that the browser opened the setup link. */
export const SETUP_COOKIE = 'fitcheck_setup';
/** Lifetime of the proof cookie, in seconds. */
export const SETUP_PROOF_MAX_AGE = 60 * 60 * 12;
/** Bytes of randomness in a setup token and in a generated secret. */
const SECRET_BYTES = 32;

const key = (secret: string) => new TextEncoder().encode(secret);
const seconds = (clock: Date) => Math.floor(clock.getTime() / 1000);

/** A new random secret: 256 bits, base64url. For the setup token, SESSION_SECRET and MCP_API_TOKEN. */
export function generateSecret(): string {
	return randomBytes(SECRET_BYTES).toString('base64url');
}

/** The SHA-256 hash of a setup token, as hex. */
export function hashSetupToken(token: string): string {
	return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** True when `token` matches `storedHash`. The compare takes the same time for each input. */
export function verifySetupToken(
	token: string | null | undefined,
	storedHash: string | null
): boolean {
	if (!token || !storedHash) return false;
	const given = Buffer.from(hashSetupToken(token), 'hex');
	const expected = Buffer.from(storedHash, 'hex');
	return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Makes the proof for SETUP_COOKIE: a JWT (HS256) bound to the hash of the current token. */
export async function signSetupProof(
	tokenHash: string,
	secret: string,
	clock: Date = new Date()
): Promise<string> {
	return new SignJWT({ purpose: 'setup', th: tokenHash })
		.setProtectedHeader({ alg: 'HS256' })
		.setIssuedAt(seconds(clock))
		.setExpirationTime(seconds(clock) + SETUP_PROOF_MAX_AGE)
		.sign(key(secret));
}

/** True when `proof` is a good proof for the current token hash. It does not throw. */
export async function verifySetupProof(
	proof: string | undefined,
	tokenHash: string | null,
	secret: string | null,
	clock: Date = new Date()
): Promise<boolean> {
	if (!proof || !tokenHash || !secret) return false;
	try {
		const { payload } = await jwtVerify(proof, key(secret), {
			algorithms: ['HS256'],
			currentDate: clock
		});
		if (payload.purpose !== 'setup' || typeof payload.th !== 'string') return false;
		const given = Buffer.from(payload.th);
		const expected = Buffer.from(tokenHash);
		return given.length === expected.length && timingSafeEqual(given, expected);
	} catch {
		return false;
	}
}

/** True when setup is complete. */
export function isSetupComplete(store: SettingsStore): boolean {
	return store.get(SETUP_COMPLETED_AT) !== null;
}

/**
 * True when env vars alone give a full login config. An install that ran before the wizard
 * existed has this, so its setup counts as complete.
 */
export function envGivesFullConfig(source: NodeJS.ProcessEnv): boolean {
	const env = readEnv(source);
	return Boolean(
		env.sessionSecret &&
		env.oidc.issuer &&
		env.oidc.clientId &&
		env.oidc.clientSecret &&
		(env.oidc.allowedSubs.length > 0 || env.oidc.allowAnyUser)
	);
}

/** The text of the one log line with the setup link. */
export function setupLogLine(origin: string, token: string): string {
	return `fitcheck setup: open ${origin}/setup?token=${token}`;
}

export interface StartSetupOptions {
	store: SettingsStore;
	/** The env vars of the process. */
	source: NodeJS.ProcessEnv;
	log?: (line: string) => void;
	makeSecret?: () => string;
}

/**
 * Runs when the server starts.
 * - Stores a new SESSION_SECRET when neither the env nor the database has one.
 * - Setup complete: deletes the token hash.
 * - Env vars give a full config: marks setup complete.
 * - Else: makes a setup token (or uses SETUP_TOKEN), stores its hash and logs the link.
 * Gives the token, or null when setup is complete.
 */
export function startSetup({
	store,
	source,
	log = console.log,
	makeSecret = generateSecret
}: StartSetupOptions): string | null {
	const env = readEnv(source, store.all());
	if (env.sources.SESSION_SECRET === 'default') store.set({ SESSION_SECRET: makeSecret() });
	if (!isSetupComplete(store) && envGivesFullConfig(source)) {
		store.set({ [SETUP_COMPLETED_AT]: new Date().toISOString() });
		log('fitcheck setup: env vars give a full config, so setup is complete');
	}
	if (isSetupComplete(store)) {
		if (store.get(SETUP_TOKEN_HASH) !== null) store.set({ [SETUP_TOKEN_HASH]: null });
		return null;
	}
	const token = env.setupToken ?? makeSecret();
	store.set({ [SETUP_TOKEN_HASH]: hashSetupToken(token) });
	log(setupLogLine(env.origin, token));
	return token;
}

/** Marks setup complete and deletes the token hash, so no token works again. */
export function finishSetup(store: SettingsStore, clock: Date = new Date()): void {
	store.set({ [SETUP_COMPLETED_AT]: clock.toISOString(), [SETUP_TOKEN_HASH]: null });
}

/** Options for the setup proof cookie. */
export function setupCookieOptions(env: Pick<Env, 'origin'>) {
	return {
		httpOnly: true,
		sameSite: 'strict' as const,
		secure: env.origin.startsWith('https://'),
		path: '/setup',
		maxAge: SETUP_PROOF_MAX_AGE
	};
}

// ---- What the wizard shows of each setting ----

export interface SettingView {
	source: SettingSource;
	/** The value, for a setting that is not secret. Always null for a secret. */
	value: string | null;
	/** True when the setting has a value (from the env or the database). */
	saved: boolean;
}

function effectiveValue(env: Env, key: SettingKey): string | null {
	switch (key) {
		case 'OIDC_ISSUER':
			return env.oidc.issuer;
		case 'OIDC_CLIENT_ID':
			return env.oidc.clientId;
		case 'OIDC_CLIENT_SECRET':
			return env.oidc.clientSecret;
		case 'OIDC_ALLOWED_SUBS':
			return env.oidc.allowedSubs.length > 0 ? env.oidc.allowedSubs.join(', ') : null;
		case 'OIDC_ALLOW_ANY_USER':
			return env.oidc.allowAnyUser ? '1' : null;
		case 'SESSION_SECRET':
			return env.sessionSecret;
		case 'MCP_API_TOKEN':
			return env.mcp.apiToken;
	}
}

/** The settings as the wizard may show them. Secrets never leave the server. */
export function settingsView(env: Env): Record<SettingKey, SettingView> {
	const view = {} as Record<SettingKey, SettingView>;
	for (const key of SETTING_KEYS) {
		const value = effectiveValue(env, key);
		view[key] = {
			source: env.sources[key],
			value: SECRET_SETTING_KEYS.includes(key) ? null : value,
			saved: value !== null
		};
	}
	return view;
}

// ---- The gate before setup is complete ----

/** True for /setup and every path under it. */
export const isSetupPath = (pathname: string) =>
	pathname === '/setup' || pathname.startsWith('/setup/');

/** Paths that work before setup is complete, with their own auth or none. */
function isOpenBeforeSetup(pathname: string): boolean {
	return (
		pathname === '/healthz' ||
		pathname === '/mcp' ||
		pathname.startsWith('/.well-known/') ||
		// The sign-in step of the wizard comes back here.
		pathname === '/auth/callback' ||
		pathname === '/auth/logout' ||
		// Static files and the build output.
		pathname.startsWith('/_app/') ||
		pathname === '/manifest.webmanifest' ||
		pathname === '/service-worker.js' ||
		pathname === '/robots.txt' ||
		pathname === '/favicon.ico' ||
		pathname.startsWith('/icons/')
	);
}

export type SetupGateDecision =
	/** Go on to the normal session gate. */
	| 'pass'
	/** A /setup path before setup is complete: check the token, the proof or the session. */
	| 'setup'
	/** Redirect to /setup. */
	| 'redirect'
	/** Answer 503: the app is not set up. */
	| 'unavailable';

/**
 * Decides what to do with a request, before the session gate.
 * After setup, and with DEV_AUTH_BYPASS=1, every request goes on to the session gate.
 */
export function setupGate(
	pathname: string,
	method: string,
	state: { complete: boolean; devAuthBypass: boolean }
): SetupGateDecision {
	if (state.complete || state.devAuthBypass) return 'pass';
	if (isSetupPath(pathname)) return 'setup';
	if (isOpenBeforeSetup(pathname)) return 'pass';
	return method === 'GET' || method === 'HEAD' ? 'redirect' : 'unavailable';
}
