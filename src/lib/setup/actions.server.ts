// The logic of the setup actions, without SvelteKit. The setup route and the settings route call
// these functions and turn the outcome into a redirect, a fail or a result.
//
// Each function takes the env and the settings store, so tests can run it on a test database.

import type { SessionUser } from '../server/auth';
import { isAdmin } from '../server/auth';
import type { Env } from '../server/env';
import type { IssuerCheckResult } from '../server/issuer-check';
import { finishSetup, isSetupComplete } from '../server/setup';
import type { SettingsStore } from '../server/settings';
import type { SetupFormResult } from './form';
import { nextStep, parseStep, stepUrl, type SetupStepId } from './steps';

export interface SetupDeps {
	env: Env;
	store: SettingsStore;
}

export type SetupOutcome =
	/** Go to this address. */
	| { kind: 'redirect'; to: string }
	/** Answer 400 with this data. */
	| { kind: 'fail'; data: SetupFormResult }
	/** Stay on the step and show this data. */
	| { kind: 'data'; data: SetupFormResult };

/**
 * The signed-in admin, or null. With DEV_AUTH_BYPASS=1 this is the dev user. A user who may sign
 * in only because of OIDC_ALLOW_ANY_USER is not an admin, so they cannot change the settings.
 */
export function ownerOf(user: SessionUser | null, env: Env): SessionUser | null {
	if (!user) return null;
	if (env.devAuthBypass) return user;
	return isAdmin(user.sub, env) ? user : null;
}

/** True when the server has all it needs to start a Pocket ID login. */
export const loginReady = (env: Env) =>
	Boolean(env.sessionSecret && env.oidc.issuer && env.oidc.clientId && env.oidc.clientSecret);

/** A trimmed text field of a form, or ''. */
export function field(data: FormData, name: string): string {
	const value = data.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

const goNext = (step: SetupStepId): SetupOutcome => ({
	kind: 'redirect',
	to: stepUrl(nextStep(step) ?? step)
});

/** The issuer to check: the env var when it sets one, else the form field. */
function issuerToCheck(env: Env, data: FormData): string {
	return env.sources.OIDC_ISSUER === 'env' ? (env.oidc.issuer ?? '') : field(data, 'issuer');
}

/** Steps that have their own main action. `next` refuses them. */
const STEPS_WITH_OWN_ACTION: readonly SetupStepId[] = ['issuer', 'client', 'owner', 'done'];

/** Moves on from a step that has nothing to save. */
export function next(data: FormData): SetupOutcome {
	const step = parseStep(field(data, 'step'));
	if (!step || STEPS_WITH_OWN_ACTION.includes(step)) {
		return { kind: 'fail', data: { step, error: 'This step has its own button.' } };
	}
	return goNext(step);
}

/** Tests the Pocket ID server. Saves nothing. */
export async function testIssuer(
	{ env }: SetupDeps,
	data: FormData,
	check: (issuer: string) => Promise<IssuerCheckResult>
): Promise<SetupOutcome> {
	const issuer = issuerToCheck(env, data);
	return { kind: 'data', data: { step: 'issuer', check: await check(issuer), values: { issuer } } };
}

/** Tests the Pocket ID server again, and saves it when the test passes. */
export async function saveIssuer(
	{ env, store }: SetupDeps,
	data: FormData,
	check: (issuer: string) => Promise<IssuerCheckResult>
): Promise<SetupOutcome> {
	const issuer = issuerToCheck(env, data);
	const result = await check(issuer);
	if (!result.ok)
		return { kind: 'fail', data: { step: 'issuer', check: result, values: { issuer } } };
	if (env.sources.OIDC_ISSUER !== 'env') store.set({ OIDC_ISSUER: result.issuer });
	return goNext('issuer');
}

/** Saves the client ID and the client secret. An empty secret keeps the saved one. */
export function saveClient({ env, store }: SetupDeps, data: FormData): SetupOutcome {
	const issues: Record<string, string> = {};
	const changes: Record<string, string> = {};
	if (env.sources.OIDC_CLIENT_ID !== 'env') {
		const clientId = field(data, 'clientId');
		if (clientId) changes.OIDC_CLIENT_ID = clientId;
		else issues.clientId = 'Paste the client ID from Pocket ID.';
	}
	if (env.sources.OIDC_CLIENT_SECRET !== 'env') {
		const clientSecret = field(data, 'clientSecret');
		if (clientSecret) changes.OIDC_CLIENT_SECRET = clientSecret;
		else if (!env.oidc.clientSecret)
			issues.clientSecret = 'Paste the client secret from Pocket ID.';
	}
	if (Object.keys(issues).length > 0) {
		// Send back the client ID only. A secret never goes back to the browser.
		return {
			kind: 'fail',
			data: { step: 'client', issues, values: { clientId: field(data, 'clientId') } }
		};
	}
	if (Object.keys(changes).length > 0) store.set(changes);
	return goNext('client');
}

/** The check before the sign-in step sends the browser to Pocket ID. Null when it may go. */
export function signInRefusal(env: Env): SetupOutcome | null {
	if (loginReady(env)) return null;
	return {
		kind: 'fail',
		data: { step: 'owner', error: 'Finish the Pocket ID server and login client steps first.' }
	};
}

/** Moves on from the sign-in step when the owner is signed in. */
export function saveOwner({ env }: SetupDeps, user: SessionUser | null): SetupOutcome {
	if (!ownerOf(user, env)) {
		return { kind: 'fail', data: { step: 'owner', error: 'Sign in with Pocket ID first.' } };
	}
	return goNext('owner');
}

const TOKEN_FROM_ENV = 'MCP_API_TOKEN is set by an env var. Change it there.';

/** Makes and saves a new static MCP token. The result holds it one time. */
export function generateMcpToken(
	{ env, store }: SetupDeps,
	makeSecret: () => string
): SetupOutcome {
	if (env.sources.MCP_API_TOKEN === 'env') {
		return { kind: 'fail', data: { step: 'connector', error: TOKEN_FROM_ENV } };
	}
	const token = makeSecret();
	store.set({ MCP_API_TOKEN: token });
	return { kind: 'data', data: { step: 'connector', newToken: token } };
}

/** Removes the saved static MCP token. */
export function removeMcpToken({ env, store }: SetupDeps): SetupOutcome {
	if (env.sources.MCP_API_TOKEN === 'env') {
		return { kind: 'fail', data: { step: 'connector', error: TOKEN_FROM_ENV } };
	}
	store.set({ MCP_API_TOKEN: null });
	return { kind: 'data', data: { step: 'connector', removed: true } };
}

/**
 * Marks setup complete. Before setup is complete, it needs a full login config and a signed-in
 * owner, except with DEV_AUTH_BYPASS=1. On success the caller deletes the setup cookie.
 */
export function finish({ env, store }: SetupDeps, user: SessionUser | null): SetupOutcome {
	if (!isSetupComplete(store)) {
		if (!env.devAuthBypass && (!loginReady(env) || !ownerOf(user, env))) {
			return {
				kind: 'fail',
				data: {
					step: 'done',
					error: 'Sign in with Pocket ID first, on the sign-in step. Then you can finish.'
				}
			};
		}
		finishSetup(store);
	}
	return { kind: 'redirect', to: stepUrl('done') };
}
