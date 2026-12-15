import { afterEach, describe, expect, it } from 'vitest';
import {
	getEnv,
	invalidateEnv,
	readBaseEnv,
	readEnv,
	resetEnvForTests,
	settingSources,
	useStoredSettings
} from './env';

describe('readEnv', () => {
	it('gives defaults', () => {
		const env = readEnv({});
		expect(env.origin).toBe('http://localhost:5173');
		expect(env.databasePath.endsWith('data/fitcheck.db')).toBe(true);
		expect(env.photosDir.endsWith('data/photos')).toBe(true);
		expect(env.devAuthBypass).toBe(false);
		expect(env.mcp).toEqual({
			apiToken: null,
			resource: 'http://localhost:5173/mcp'
		});
	});

	it('reads lists', () => {
		const env = readEnv({ OIDC_ALLOWED_SUBS: 'a, b' });
		expect(env.oidc.allowedSubs).toEqual(['a', 'b']);
	});

	it('refuses DEV_AUTH_BYPASS in production', () => {
		expect(() => readEnv({ DEV_AUTH_BYPASS: '1', NODE_ENV: 'production' })).toThrow();
	});
});

describe('review guards', () => {
	it('refuses DEV_AUTH_BYPASS when ORIGIN is not localhost', () => {
		expect(() => readEnv({ DEV_AUTH_BYPASS: '1', ORIGIN: 'https://fitcheck.example.com' })).toThrow(
			/localhost/
		);
	});

	it('permits DEV_AUTH_BYPASS on localhost', () => {
		expect(readEnv({ DEV_AUTH_BYPASS: '1', ORIGIN: 'http://127.0.0.1:3000' }).devAuthBypass).toBe(
			true
		);
	});

	it('refuses a short SESSION_SECRET', () => {
		expect(() => readEnv({ SESSION_SECRET: 'x' })).toThrow(/SESSION_SECRET/);
	});
});

describe('stored settings', () => {
	const stored = {
		OIDC_ISSUER: 'https://stored.example.com/',
		OIDC_CLIENT_ID: 'stored-id',
		OIDC_ALLOWED_SUBS: 'stored-sub',
		SESSION_SECRET: 'a-stored-secret-with-enough-length-000000'
	};

	it('uses a stored value when the env var is not set', () => {
		const env = readEnv({}, stored);
		expect(env.oidc.issuer).toBe('https://stored.example.com');
		expect(env.oidc.clientId).toBe('stored-id');
		expect(env.oidc.allowedSubs).toEqual(['stored-sub']);
		expect(env.sessionSecret).toBe(stored.SESSION_SECRET);
	});

	it('lets an env var win over a stored value', () => {
		const env = readEnv(
			{ OIDC_ISSUER: 'https://env.example.com', OIDC_ALLOWED_SUBS: 'a,b' },
			stored
		);
		expect(env.oidc.issuer).toBe('https://env.example.com');
		expect(env.oidc.allowedSubs).toEqual(['a', 'b']);
		expect(env.oidc.clientId).toBe('stored-id');
	});

	it('reads OIDC_ALLOW_ANY_USER from the env or the database', () => {
		expect(readEnv({}, { OIDC_ALLOW_ANY_USER: '1' }).oidc.allowAnyUser).toBe(true);
		expect(readEnv({}, { OIDC_ALLOW_ANY_USER: '0' }).oidc.allowAnyUser).toBe(false);
		expect(
			readEnv({ OIDC_ALLOW_ANY_USER: '0' }, { OIDC_ALLOW_ANY_USER: '1' }).oidc.allowAnyUser
		).toBe(false);
	});

	it('reads REMBG_URL and refuses an address that is not http', () => {
		expect(readBaseEnv({ REMBG_URL: 'http://rembg:7000/' }).rembgUrl).toBe('http://rembg:7000');
		expect(readBaseEnv({}).rembgUrl).toBeNull();
		expect(() => readBaseEnv({ REMBG_URL: 'rembg:7000' })).toThrow(/REMBG_URL/);
	});

	it('treats an empty env var as not set', () => {
		expect(readEnv({ OIDC_ISSUER: '  ' }, stored).oidc.issuer).toBe('https://stored.example.com');
	});

	it('reports the source of each setting', () => {
		expect(settingSources({ OIDC_ISSUER: 'https://env.example.com' }, stored)).toEqual({
			OIDC_ISSUER: 'env',
			OIDC_CLIENT_ID: 'stored',
			OIDC_CLIENT_SECRET: 'default',
			OIDC_ALLOWED_SUBS: 'stored',
			OIDC_ALLOW_ANY_USER: 'default',
			SESSION_SECRET: 'stored',
			MCP_API_TOKEN: 'default'
		});
		expect(readEnv({}, stored).sources.OIDC_CLIENT_ID).toBe('stored');
	});

	it('ignores stored keys that are not settings', () => {
		const env = readEnv({}, { ORIGIN: 'https://evil.example.com', DEV_AUTH_BYPASS: '1' });
		expect(env.origin).toBe('http://localhost:5173');
		expect(env.devAuthBypass).toBe(false);
	});

	it('keeps the guards for stored values', () => {
		expect(() => readEnv({}, { SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/);
		expect(readEnv({}, { OIDC_ALLOWED_SUBS: '' }).oidc.allowedSubs).toEqual([]);
		expect(readEnv({}, {}).oidc.allowAnyUser).toBe(false);
	});
});

describe('readBaseEnv', () => {
	it('reads only the base values', () => {
		const base = readBaseEnv({ ORIGIN: 'https://x.example.com/', OIDC_ISSUER: 'https://id' });
		expect(base.origin).toBe('https://x.example.com');
		expect(base.setupToken).toBeNull();
		expect('oidc' in base).toBe(false);
	});

	it('refuses a short SETUP_TOKEN', () => {
		expect(() => readBaseEnv({ SETUP_TOKEN: 'short' })).toThrow(/SETUP_TOKEN/);
		expect(readBaseEnv({ SETUP_TOKEN: 'x'.repeat(22) }).setupToken).toBe('x'.repeat(22));
	});
});

describe('getEnv', () => {
	afterEach(() => {
		resetEnvForTests();
	});

	it('reads the stored settings again after invalidateEnv', () => {
		let stored: Record<string, string> = { OIDC_CLIENT_ID: 'one' };
		const before = process.env.OIDC_CLIENT_ID;
		delete process.env.OIDC_CLIENT_ID;
		try {
			useStoredSettings(() => stored);
			expect(getEnv().oidc.clientId).toBe('one');
			stored = { OIDC_CLIENT_ID: 'two' };
			expect(getEnv().oidc.clientId).toBe('one');
			invalidateEnv();
			expect(getEnv().oidc.clientId).toBe('two');
		} finally {
			if (before !== undefined) process.env.OIDC_CLIENT_ID = before;
		}
	});
});
