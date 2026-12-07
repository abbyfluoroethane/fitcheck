import { describe, expect, it } from 'vitest';
import { readEnv } from './env';
import { SETUP_COMPLETED_AT, SETUP_TOKEN_HASH, createSettingsStore } from './settings';
import {
	SETUP_PROOF_MAX_AGE,
	envGivesFullConfig,
	finishSetup,
	generateSecret,
	hashSetupToken,
	isSetupComplete,
	settingsView,
	setupCookieOptions,
	setupGate,
	setupLogLine,
	signSetupProof,
	startSetup,
	verifySetupProof,
	verifySetupToken
} from './setup';
import { createTestDb } from './testing/db';

const secret = 'a-test-secret-with-enough-length-0123456789';
const t0 = new Date('2026-01-01T00:00:00Z');
const after = (s: number) => new Date(t0.getTime() + s * 1000);
const newStore = () => createSettingsStore(createTestDb());

function start(source: NodeJS.ProcessEnv = {}, store = newStore()) {
	const lines: string[] = [];
	const token = startSetup({ store, source, log: (line) => lines.push(line) });
	return { token, lines, store };
}

describe('setup token', () => {
	it('is random, base64url and has at least 128 bits', () => {
		const a = generateSecret();
		expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(Buffer.from(a, 'base64url').length).toBeGreaterThanOrEqual(16);
		expect(generateSecret()).not.toBe(a);
	});

	it('verifies against its SHA-256 hash', () => {
		const token = generateSecret();
		const hash = hashSetupToken(token);
		expect(hash).toMatch(/^[0-9a-f]{64}$/);
		expect(verifySetupToken(token, hash)).toBe(true);
		expect(verifySetupToken(`${token}x`, hash)).toBe(false);
		expect(verifySetupToken('', hash)).toBe(false);
		expect(verifySetupToken(null, hash)).toBe(false);
	});

	it('is refused when no hash is stored', () => {
		expect(verifySetupToken(generateSecret(), null)).toBe(false);
	});
});

describe('setup proof', () => {
	const hash = hashSetupToken('token-0123456789012345678');

	it('round trips', async () => {
		const proof = await signSetupProof(hash, secret, t0);
		expect(await verifySetupProof(proof, hash, secret, after(60))).toBe(true);
	});

	it('is refused for another token, another secret, after expiry or with no hash', async () => {
		const proof = await signSetupProof(hash, secret, t0);
		expect(await verifySetupProof(proof, hashSetupToken('other'), secret, t0)).toBe(false);
		expect(await verifySetupProof(proof, hash, `${secret}-other`, t0)).toBe(false);
		expect(await verifySetupProof(proof, hash, secret, after(SETUP_PROOF_MAX_AGE + 5))).toBe(false);
		expect(await verifySetupProof(proof, null, secret, t0)).toBe(false);
		expect(await verifySetupProof(undefined, hash, secret, t0)).toBe(false);
		expect(await verifySetupProof('junk', hash, secret, t0)).toBe(false);
	});

	it('cookie is httpOnly, strict, on /setup and secure on https', () => {
		expect(setupCookieOptions({ origin: 'https://x.example.com' })).toMatchObject({
			httpOnly: true,
			sameSite: 'strict',
			path: '/setup',
			secure: true
		});
		expect(setupCookieOptions({ origin: 'http://localhost:3000' }).secure).toBe(false);
	});
});

describe('startSetup', () => {
	it('logs one line with the link and stores only the hash', () => {
		const { token, lines, store } = start({ ORIGIN: 'https://fit.example.com' });
		expect(token).not.toBeNull();
		expect(lines).toEqual([`fitcheck setup: open https://fit.example.com/setup?token=${token}`]);
		expect(store.get(SETUP_TOKEN_HASH)).toBe(hashSetupToken(token!));
		expect(Object.values(store.all())).not.toContain(token);
	});

	it('makes a new token at each start', () => {
		const first = start();
		const second = start({}, first.store);
		expect(second.token).not.toBe(first.token);
		expect(verifySetupToken(first.token, first.store.get(SETUP_TOKEN_HASH))).toBe(false);
	});

	it('uses SETUP_TOKEN when it is set', () => {
		const { token, lines } = start({ SETUP_TOKEN: 'my-own-setup-token-0123456789' });
		expect(token).toBe('my-own-setup-token-0123456789');
		expect(lines[0]).toBe(setupLogLine('http://localhost:5173', token!));
	});

	it('stores a session secret when none is set', () => {
		const { store } = start();
		expect(store.get('SESSION_SECRET')!.length).toBeGreaterThanOrEqual(32);
		const again = store.get('SESSION_SECRET');
		start({}, store);
		expect(store.get('SESSION_SECRET')).toBe(again);
	});

	it('stores no session secret when the env var sets one', () => {
		const { store } = start({ SESSION_SECRET: secret });
		expect(store.get('SESSION_SECRET')).toBeNull();
	});

	it('logs nothing and deletes the hash when setup is complete', () => {
		const store = newStore();
		store.set({ [SETUP_COMPLETED_AT]: t0.toISOString(), [SETUP_TOKEN_HASH]: 'abc' });
		const { token, lines } = start({}, store);
		expect(token).toBeNull();
		expect(lines).toEqual([]);
		expect(store.get(SETUP_TOKEN_HASH)).toBeNull();
	});

	it('marks setup complete when env vars give a full config', () => {
		const full = {
			SESSION_SECRET: secret,
			OIDC_ISSUER: 'https://id.example.com',
			OIDC_CLIENT_ID: 'id',
			OIDC_CLIENT_SECRET: 'shh',
			OIDC_ALLOWED_SUBS: 'abby'
		};
		expect(envGivesFullConfig(full)).toBe(true);
		expect(envGivesFullConfig({ ...full, OIDC_ALLOWED_SUBS: '' })).toBe(false);
		expect(envGivesFullConfig({ ...full, OIDC_ALLOWED_SUBS: '', OIDC_ALLOW_ANY_USER: '1' })).toBe(
			true
		);
		const { token, store } = start(full);
		expect(token).toBeNull();
		expect(isSetupComplete(store)).toBe(true);
		expect(store.get(SETUP_TOKEN_HASH)).toBeNull();
	});
});

describe('finishSetup', () => {
	it('marks setup complete and refuses the token after', () => {
		const { token, store } = start();
		expect(verifySetupToken(token, store.get(SETUP_TOKEN_HASH))).toBe(true);
		finishSetup(store, t0);
		expect(isSetupComplete(store)).toBe(true);
		expect(store.get(SETUP_COMPLETED_AT)).toBe(t0.toISOString());
		expect(verifySetupToken(token, store.get(SETUP_TOKEN_HASH))).toBe(false);
	});

	it('makes a proof from before useless', async () => {
		const { store } = start();
		const hash = store.get(SETUP_TOKEN_HASH);
		const proof = await signSetupProof(hash!, secret);
		finishSetup(store);
		expect(await verifySetupProof(proof, store.get(SETUP_TOKEN_HASH), secret)).toBe(false);
	});
});

describe('setupGate', () => {
	const before = { complete: false, devAuthBypass: false };
	const done = { complete: true, devAuthBypass: false };

	it.each([
		['/setup', 'GET', 'setup'],
		['/setup', 'POST', 'setup'],
		['/setup/__data.json', 'GET', 'setup'],
		['/healthz', 'GET', 'pass'],
		['/mcp', 'POST', 'pass'],
		['/.well-known/oauth-protected-resource/mcp', 'GET', 'pass'],
		['/auth/callback', 'GET', 'pass'],
		['/_app/immutable/entry/start.js', 'GET', 'pass'],
		['/manifest.webmanifest', 'GET', 'pass'],
		['/icons/icon-192.png', 'GET', 'pass'],
		['/', 'GET', 'redirect'],
		['/add', 'GET', 'redirect'],
		['/auth/login', 'GET', 'redirect'],
		['/setupx', 'GET', 'redirect'],
		['/photos/x/thumb', 'HEAD', 'redirect'],
		['/add', 'POST', 'unavailable'],
		['/items/1', 'DELETE', 'unavailable']
	])('before setup: %s %s gives %s', (path, method, decision) => {
		expect(setupGate(path, method, before)).toBe(decision);
	});

	it.each(['/', '/setup', '/add', '/auth/login'])(
		'after setup: %s goes to the session gate',
		(path) => {
			expect(setupGate(path, 'GET', done)).toBe('pass');
			expect(setupGate(path, 'POST', done)).toBe('pass');
		}
	);

	it('lets DEV_AUTH_BYPASS skip the setup gate', () => {
		expect(setupGate('/', 'GET', { complete: false, devAuthBypass: true })).toBe('pass');
	});
});

describe('settingsView', () => {
	it('never gives a secret value and names the source', () => {
		const env = readEnv(
			{ OIDC_CLIENT_SECRET: 'env-secret', MCP_API_TOKEN: 'env-token' },
			{ OIDC_ISSUER: 'https://id.example.com', SESSION_SECRET: secret }
		);
		const view = settingsView(env);
		expect(view.OIDC_ISSUER).toEqual({
			source: 'stored',
			value: 'https://id.example.com',
			saved: true
		});
		expect(view.OIDC_CLIENT_SECRET).toEqual({ source: 'env', value: null, saved: true });
		expect(view.SESSION_SECRET).toEqual({ source: 'stored', value: null, saved: true });
		expect(view.MCP_API_TOKEN.value).toBeNull();
		expect(view.OIDC_CLIENT_ID).toEqual({ source: 'default', value: null, saved: false });
		expect(JSON.stringify(view)).not.toMatch(/env-secret|env-token|a-test-secret/);
	});
});
