import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { DEV_USER, type SessionUser } from '../server/auth';
import { readEnv } from '../server/env';
import type { IssuerCheckResult } from '../server/issuer-check';
import { SETUP_COMPLETED_AT, SETUP_TOKEN_HASH, createSettingsStore } from '../server/settings';
import { isSetupComplete, settingsView } from '../server/setup';
import { createTestDb } from '../server/testing/db';
import {
	finish,
	generateMcpToken,
	loginReady,
	next,
	ownerOf,
	removeMcpToken,
	saveClient,
	saveIssuer,
	saveOwner,
	signInRefusal,
	testIssuer,
	type SetupDeps
} from './actions.server';
import { settle } from './settle.server';

const SECRET = 'a-test-secret-with-enough-length-0123456789';
const ISSUER = 'https://id.example.com';
const owner: SessionUser = { sub: 'owner-sub', name: 'Abby', email: null };

/** A store and an env that reads it, like getEnv() does. */
function setupDeps(source: NodeJS.ProcessEnv = {}, stored: Record<string, string> = {}) {
	const store = createSettingsStore(createTestDb());
	store.set({ SESSION_SECRET: SECRET, [SETUP_TOKEN_HASH]: 'f'.repeat(64), ...stored });
	return {
		store,
		get env() {
			return readEnv({ ORIGIN: 'https://fit.example.com', ...source }, store.all());
		}
	} satisfies SetupDeps;
}

function form(values: Record<string, string>): FormData {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return data;
}

const pass = (issuer = ISSUER): IssuerCheckResult => ({ ok: true, issuer, message: 'Works.' });
const refuse: IssuerCheckResult = { ok: false, reason: 'unreachable', message: 'No answer.' };

describe('next', () => {
	it('moves through the steps in order', () => {
		const order = ['welcome', 'origin', 'connector'].map((step) => next(form({ step })));
		expect(order).toEqual([
			{ kind: 'redirect', to: '/setup?step=origin' },
			{ kind: 'redirect', to: '/setup?step=issuer' },
			{ kind: 'redirect', to: '/setup?step=done' }
		]);
	});

	it('refuses a step with its own button, or no step', () => {
		for (const step of ['issuer', 'client', 'owner', 'done', 'nope', '']) {
			expect(next(form({ step })).kind).toBe('fail');
		}
	});
});

describe('issuer', () => {
	it('tests the form value and saves nothing', async () => {
		const deps = setupDeps();
		const check = vi.fn(() => Promise.resolve(pass()));
		const outcome = await testIssuer(deps, form({ issuer: ` ${ISSUER} ` }), check);
		expect(check).toHaveBeenCalledWith(ISSUER);
		expect(outcome).toMatchObject({ kind: 'data', data: { step: 'issuer', check: { ok: true } } });
		expect(deps.store.get('OIDC_ISSUER')).toBeNull();
	});

	it('saves the issuer that the check gives, then goes on', async () => {
		const deps = setupDeps();
		const outcome = await saveIssuer(deps, form({ issuer: `${ISSUER}/` }), () =>
			Promise.resolve(pass())
		);
		expect(outcome).toEqual({ kind: 'redirect', to: '/setup?step=client' });
		expect(deps.store.get('OIDC_ISSUER')).toBe(ISSUER);
	});

	it('saves nothing when the check fails, and keeps the value', async () => {
		const deps = setupDeps();
		const outcome = await saveIssuer(deps, form({ issuer: 'https://bad.example' }), () =>
			Promise.resolve(refuse)
		);
		expect(outcome).toEqual({
			kind: 'fail',
			data: { step: 'issuer', check: refuse, values: { issuer: 'https://bad.example' } }
		});
		expect(deps.store.get('OIDC_ISSUER')).toBeNull();
	});

	it('checks the env var and ignores the form when OIDC_ISSUER is set', async () => {
		const deps = setupDeps({ OIDC_ISSUER: 'https://env.example.com' });
		const check = vi.fn(() => Promise.resolve(pass('https://env.example.com')));
		const outcome = await saveIssuer(deps, form({ issuer: 'https://form.example' }), check);
		expect(check).toHaveBeenCalledWith('https://env.example.com');
		expect(outcome.kind).toBe('redirect');
		expect(deps.store.get('OIDC_ISSUER')).toBeNull();
	});
});

describe('client', () => {
	it('saves the client ID and secret', () => {
		const deps = setupDeps();
		const outcome = saveClient(deps, form({ clientId: 'cid', clientSecret: 'shh' }));
		expect(outcome).toEqual({ kind: 'redirect', to: '/setup?step=owner' });
		expect(deps.store.get('OIDC_CLIENT_ID')).toBe('cid');
		expect(deps.store.get('OIDC_CLIENT_SECRET')).toBe('shh');
	});

	it('asks for both when empty, and never sends the secret back', () => {
		const deps = setupDeps();
		const outcome = saveClient(deps, form({ clientId: '', clientSecret: '' }));
		expect(outcome.kind).toBe('fail');
		expect(Object.keys(outcome.kind === 'fail' ? outcome.data.issues! : {})).toEqual([
			'clientId',
			'clientSecret'
		]);
		const typed = saveClient(deps, form({ clientId: '', clientSecret: 'typed-secret' }));
		expect(JSON.stringify(typed)).not.toContain('typed-secret');
		expect(deps.store.get('OIDC_CLIENT_SECRET')).toBeNull();
	});

	it('keeps the saved secret when the field is empty', () => {
		const deps = setupDeps({}, { OIDC_CLIENT_SECRET: 'old' });
		expect(saveClient(deps, form({ clientId: 'cid', clientSecret: '' })).kind).toBe('redirect');
		expect(deps.store.get('OIDC_CLIENT_SECRET')).toBe('old');
	});

	it('does not store a value that an env var sets', () => {
		const deps = setupDeps({ OIDC_CLIENT_ID: 'env-id', OIDC_CLIENT_SECRET: 'env-secret' });
		const outcome = saveClient(deps, form({ clientId: 'form-id', clientSecret: 'form-secret' }));
		expect(outcome.kind).toBe('redirect');
		expect(deps.store.get('OIDC_CLIENT_ID')).toBeNull();
		expect(deps.store.get('OIDC_CLIENT_SECRET')).toBeNull();
		expect(deps.env.oidc.clientId).toBe('env-id');
	});
});

describe('owner', () => {
	const full = { OIDC_ISSUER: ISSUER, OIDC_CLIENT_ID: 'cid', OIDC_CLIENT_SECRET: 'shh' };

	it('needs the issuer and the client before the sign-in starts', () => {
		expect(signInRefusal(setupDeps().env)?.kind).toBe('fail');
		expect(loginReady(setupDeps({}, full).env)).toBe(true);
		expect(signInRefusal(setupDeps({}, full).env)).toBeNull();
	});

	it('takes only an allowed user as the owner', () => {
		const deps = setupDeps({}, { ...full, OIDC_ALLOWED_SUBS: owner.sub });
		expect(ownerOf(owner, deps.env)).toEqual(owner);
		expect(ownerOf({ ...owner, sub: 'someone-else' }, deps.env)).toBeNull();
		expect(ownerOf(null, deps.env)).toBeNull();
		expect(saveOwner(deps, null).kind).toBe('fail');
		expect(saveOwner(deps, owner)).toEqual({ kind: 'redirect', to: '/setup?step=connector' });
	});

	it('takes the dev user with DEV_AUTH_BYPASS=1', () => {
		const deps = setupDeps({ DEV_AUTH_BYPASS: '1', ORIGIN: 'http://localhost:5173' });
		expect(ownerOf(DEV_USER, deps.env)).toEqual(DEV_USER);
	});
});

describe('static MCP token', () => {
	it('makes a token, saves it and gives it one time', () => {
		const deps = setupDeps();
		const outcome = generateMcpToken(deps, () => 'new-token');
		expect(outcome).toEqual({ kind: 'data', data: { step: 'connector', newToken: 'new-token' } });
		expect(deps.store.get('MCP_API_TOKEN')).toBe('new-token');
		// The view that the pages load never holds it.
		expect(JSON.stringify(settingsView(deps.env))).not.toContain('new-token');
	});

	it('removes the token', () => {
		const deps = setupDeps({}, { MCP_API_TOKEN: 'old' });
		expect(removeMcpToken(deps)).toEqual({
			kind: 'data',
			data: { step: 'connector', removed: true }
		});
		expect(deps.store.get('MCP_API_TOKEN')).toBeNull();
	});

	it('changes nothing when the env var sets the token', () => {
		const deps = setupDeps({ MCP_API_TOKEN: 'env-token' }, { MCP_API_TOKEN: 'stored' });
		expect(generateMcpToken(deps, () => 'new').kind).toBe('fail');
		expect(removeMcpToken(deps).kind).toBe('fail');
		expect(deps.store.get('MCP_API_TOKEN')).toBe('stored');
	});
});

describe('finish', () => {
	const full = {
		OIDC_ISSUER: ISSUER,
		OIDC_CLIENT_ID: 'cid',
		OIDC_CLIENT_SECRET: 'shh',
		OIDC_ALLOWED_SUBS: owner.sub
	};

	it('refuses with no signed-in owner', () => {
		const deps = setupDeps({}, full);
		expect(finish(deps, null).kind).toBe('fail');
		expect(finish(deps, { ...owner, sub: 'stranger' }).kind).toBe('fail');
		expect(isSetupComplete(deps.store)).toBe(false);
	});

	it('refuses an owner when the login config is not full', () => {
		const deps = setupDeps({}, { OIDC_ALLOWED_SUBS: owner.sub });
		expect(finish(deps, owner).kind).toBe('fail');
		expect(isSetupComplete(deps.store)).toBe(false);
	});

	it('completes setup and deletes the token hash', () => {
		const deps = setupDeps({}, full);
		expect(finish(deps, owner)).toEqual({ kind: 'redirect', to: '/setup?step=done' });
		expect(deps.store.get(SETUP_COMPLETED_AT)).not.toBeNull();
		expect(deps.store.get(SETUP_TOKEN_HASH)).toBeNull();
	});

	it('completes setup with DEV_AUTH_BYPASS=1', () => {
		const deps = setupDeps({ DEV_AUTH_BYPASS: '1', ORIGIN: 'http://localhost:5173' });
		expect(finish(deps, DEV_USER).kind).toBe('redirect');
		expect(isSetupComplete(deps.store)).toBe(true);
	});
});

describe('settle', () => {
	it('throws a 303 redirect, returns a 400 fail or the data', () => {
		let thrown: unknown;
		try {
			settle({ kind: 'redirect', to: '/setup?step=done' });
		} catch (err) {
			thrown = err;
		}
		expect(isRedirect(thrown) && thrown.status === 303 && thrown.location).toBe('/setup?step=done');
		expect(settle({ kind: 'fail', data: { error: 'x' } })).toMatchObject({
			status: 400,
			data: { error: 'x' }
		});
		expect(settle({ kind: 'data', data: { removed: true } })).toEqual({ removed: true });
	});
});
