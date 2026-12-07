import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { readEnv } from './env';
import {
	LOGIN_MAX_AGE,
	SESSION_MAX_AGE,
	cleanReturnTo,
	decideLoginAccess,
	isAllowedSub,
	requireOidcSettings,
	signLoginState,
	signSession,
	verifyLoginState,
	verifySession,
	type SessionUser
} from './auth';

const secret = 'a-test-secret-with-enough-length-0123456789';
const user: SessionUser = { sub: 'user-1', name: 'Abby', email: 'abby@example.com' };
const t0 = new Date('2026-01-01T00:00:00Z');
const after = (s: number) => new Date(t0.getTime() + s * 1000);

describe('session token', () => {
	it('round trips', async () => {
		const token = await signSession(user, secret, t0);
		expect(await verifySession(token, secret, after(60))).toEqual(user);
	});

	it('keeps a null email', async () => {
		const token = await signSession({ ...user, email: null }, secret, t0);
		expect(await verifySession(token, secret, t0)).toEqual({ ...user, email: null });
	});

	it('gives null for an expired token', async () => {
		const token = await signSession(user, secret, t0);
		expect(await verifySession(token, secret, after(SESSION_MAX_AGE + 5))).toBeNull();
	});

	it('gives null for a token signed with another secret', async () => {
		const token = await signSession(user, 'another-secret-with-enough-length-9876', t0);
		expect(await verifySession(token, secret, t0)).toBeNull();
	});

	it('gives null for a changed token', async () => {
		const token = await signSession(user, secret, t0);
		const [head, body, sig] = token.split('.');
		const forged = Buffer.from(JSON.stringify({ sub: 'someone-else', exp: 9999999999 })).toString(
			'base64url'
		);
		expect(await verifySession(`${head}.${forged}.${sig}`, secret, t0)).toBeNull();
		expect(await verifySession(`${head}.${body}.x${sig}`, secret, t0)).toBeNull();
	});

	it('gives null for a token with another algorithm', async () => {
		const token = await new SignJWT({ name: 'x' })
			.setProtectedHeader({ alg: 'HS384' })
			.setSubject('user-1')
			.setExpirationTime(Math.floor(t0.getTime() / 1000) + 100)
			.sign(new TextEncoder().encode(secret));
		expect(await verifySession(token, secret, t0)).toBeNull();
	});

	it('gives null for missing or junk input and does not throw', async () => {
		expect(await verifySession(undefined, secret, t0)).toBeNull();
		expect(await verifySession('', secret, t0)).toBeNull();
		expect(await verifySession('not.a.jwt', secret, t0)).toBeNull();
		expect(await verifySession(await signSession(user, secret, t0), null, t0)).toBeNull();
	});
});

describe('login state', () => {
	const login = { state: 's', nonce: 'n', codeVerifier: 'v', returnTo: '/items/1' };

	it('round trips and expires after 10 minutes', async () => {
		const token = await signLoginState(login, secret, t0);
		expect(await verifyLoginState(token, secret, after(60))).toEqual(login);
		expect(await verifyLoginState(token, secret, after(LOGIN_MAX_AGE + 5))).toBeNull();
	});

	it('cleans returnTo and rejects a wrong secret', async () => {
		const token = await signLoginState({ ...login, returnTo: '//evil.example' }, secret, t0);
		expect((await verifyLoginState(token, secret, t0))?.returnTo).toBe('/');
		expect(await verifyLoginState(token, 'other-secret-other-secret-other-secret', t0)).toBeNull();
	});
});

describe('cleanReturnTo', () => {
	it('keeps a path on this site', () => {
		expect(cleanReturnTo('/items/1')).toBe('/items/1');
		expect(cleanReturnTo('/?category=tops&section=Jeans')).toBe('/?category=tops&section=Jeans');
	});

	it.each(['//evil.example', 'https://evil.example', '/\\evil', '', 'items/1', '/a\nb'])(
		'refuses %j',
		(value) => {
			expect(cleanReturnTo(value)).toBe('/');
		}
	);

	it('refuses null and undefined', () => {
		expect(cleanReturnTo(null)).toBe('/');
		expect(cleanReturnTo(undefined)).toBe('/');
	});
});

describe('allowed subs', () => {
	it('lets nobody in when the list is empty', () => {
		expect(isAllowedSub('anyone', [])).toBe(false);
	});

	it('lets every user in with allowAnyUser', () => {
		expect(isAllowedSub('anyone', [], true)).toBe(true);
	});

	it('lets in only the listed users', () => {
		expect(isAllowedSub('a', ['a', 'b'])).toBe(true);
		expect(isAllowedSub('c', ['a', 'b'])).toBe(false);
	});
});

describe('requireOidcSettings', () => {
	const full = {
		SESSION_SECRET: secret,
		OIDC_ISSUER: 'https://id.example.com/',
		OIDC_CLIENT_ID: 'id',
		OIDC_CLIENT_SECRET: 'shh'
	};

	it('gives the settings when all are set', () => {
		expect(requireOidcSettings(readEnv(full))).toEqual({
			secret,
			issuer: 'https://id.example.com',
			clientId: 'id',
			clientSecret: 'shh'
		});
	});

	it.each(['SESSION_SECRET', 'OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'])(
		'names %s when it is missing',
		(name) => {
			const source: NodeJS.ProcessEnv = { ...full };
			delete source[name];
			expect(() => requireOidcSettings(readEnv(source))).toThrow(name);
		}
	);
});

describe('setup mode login', () => {
	const stored = { OIDC_ALLOWED_SUBS: 'old-owner' };

	it('carries the setup flag in the signed login state', async () => {
		const login = { state: 's', nonce: 'n', codeVerifier: 'v', returnTo: '/setup?step=owner' };
		const token = await signLoginState({ ...login, setup: true }, secret, t0);
		expect(await verifyLoginState(token, secret, t0)).toEqual({ ...login, setup: true });
		const plain = await signLoginState(login, secret, t0);
		expect(await verifyLoginState(plain, secret, t0)).toEqual(login);
	});

	it('claims the app for the user when the env var does not set the list', () => {
		expect(decideLoginAccess('abby', readEnv({}), true)).toEqual({ allowed: true, claim: true });
		expect(decideLoginAccess('abby', readEnv({}, stored), true)).toEqual({
			allowed: true,
			claim: true
		});
	});

	it('does not claim when OIDC_ALLOWED_SUBS is set by the env var', () => {
		const env = readEnv({ OIDC_ALLOWED_SUBS: 'abby' }, stored);
		expect(decideLoginAccess('abby', env, true)).toEqual({ allowed: true, claim: false });
		expect(decideLoginAccess('mallory', env, true)).toEqual({ allowed: false, claim: false });
	});

	it('never claims outside setup mode', () => {
		expect(decideLoginAccess('abby', readEnv({}), false)).toEqual({ allowed: false, claim: false });
		expect(decideLoginAccess('old-owner', readEnv({}, stored), false)).toEqual({
			allowed: true,
			claim: false
		});
	});
});
