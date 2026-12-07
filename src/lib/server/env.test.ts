import { describe, expect, it } from 'vitest';
import { readEnv } from './env';

describe('readEnv', () => {
	it('gives defaults', () => {
		const env = readEnv({});
		expect(env.origin).toBe('http://localhost:5173');
		expect(env.databasePath.endsWith('data/fitcheck.db')).toBe(true);
		expect(env.photosDir.endsWith('data/photos')).toBe(true);
		expect(env.devAuthBypass).toBe(false);
		expect(env.mcp).toEqual({
			apiToken: null,
			resource: 'http://localhost:5173/mcp',
			audiences: ['http://localhost:5173/mcp'],
			scopes: ['openid']
		});
	});

	it('reads lists', () => {
		const env = readEnv({
			OIDC_ALLOWED_SUBS: 'a, b',
			MCP_OAUTH_AUDIENCE: 'https://x/mcp/, client-1',
			MCP_OAUTH_SCOPES: 'openid profile'
		});
		expect(env.oidc.allowedSubs).toEqual(['a', 'b']);
		expect(env.mcp.audiences).toEqual(['https://x/mcp', 'client-1']);
		expect(env.mcp.scopes).toEqual(['openid', 'profile']);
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
