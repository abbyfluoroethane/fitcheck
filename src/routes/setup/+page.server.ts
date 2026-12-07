// The setup wizard. Before setup is complete, src/hooks.server.ts lets a request in only with
// the setup token, its proof cookie or an owner session. After setup, it needs a normal session,
// and this page is the settings page.

import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { beginLogin, isAllowedSub, type SessionUser } from '#lib/server/auth.ts';
import { getEnv, type Env } from '#lib/server/env.ts';
import { checkIssuer } from '#lib/server/issuer-check.ts';
import { getSettings } from '#lib/server/settings.ts';
import {
	SETUP_COOKIE,
	finishSetup,
	generateSecret,
	isSetupComplete,
	setupCookieOptions,
	settingsView
} from '#lib/server/setup.ts';
import { nextStep, parseStep, stepUrl, type SetupStepId } from '#lib/setup/steps.ts';
import type { Actions, PageServerLoad } from './$types';

/** The signed-in owner, or null. With DEV_AUTH_BYPASS=1 this is the dev user. */
function ownerOf(user: SessionUser | null, env: Env): SessionUser | null {
	if (!user) return null;
	if (env.devAuthBypass) return user;
	return isAllowedSub(user.sub, env.oidc.allowedSubs, env.oidc.allowAnyUser) ? user : null;
}

const loginReady = (env: Env) =>
	Boolean(env.sessionSecret && env.oidc.issuer && env.oidc.clientId && env.oidc.clientSecret);

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.setupLocked) return { locked: true as const };
	const env = getEnv();
	const complete = isSetupComplete(getSettings());
	const step = parseStep(url.searchParams.get('step')) ?? (complete ? null : 'welcome');
	return {
		locked: false as const,
		complete,
		step,
		origin: env.origin,
		requestOrigin: url.origin,
		callbackUrl: `${env.origin}/auth/callback`,
		mcpUrl: env.mcp.resource,
		settings: settingsView(env),
		owner: ownerOf(locals.user, env),
		loginReady: loginReady(env),
		devAuthBypass: env.devAuthBypass
	};
};

const field = (data: FormData, name: string) => {
	const value = data.get(name);
	return typeof value === 'string' ? value.trim() : '';
};

function goNext(step: SetupStepId): never {
	redirect(303, stepUrl(nextStep(step) ?? step));
}

/** The issuer to check: the env var when it sets one, else the form field. */
function issuerToCheck(env: Env, data: FormData): string {
	return env.sources.OIDC_ISSUER === 'env' ? (env.oidc.issuer ?? '') : field(data, 'issuer');
}

export const actions: Actions = {
	/** Moves on from a step that has nothing to save. */
	next: async ({ request }) => {
		const step = parseStep(field(await request.formData(), 'step'));
		if (!step || ['issuer', 'client', 'owner', 'done'].includes(step)) {
			return fail(400, { step, error: 'This step has its own button.' });
		}
		goNext(step);
	},

	testIssuer: async ({ request }) => {
		const data = await request.formData();
		const issuer = issuerToCheck(getEnv(), data);
		return { step: 'issuer', check: await checkIssuer(issuer), values: { issuer } };
	},

	saveIssuer: async ({ request }) => {
		const env = getEnv();
		const data = await request.formData();
		const issuer = issuerToCheck(env, data);
		const check = await checkIssuer(issuer);
		if (!check.ok) return fail(400, { step: 'issuer', check, values: { issuer } });
		if (env.sources.OIDC_ISSUER !== 'env') getSettings().set({ OIDC_ISSUER: check.issuer });
		goNext('issuer');
	},

	saveClient: async ({ request }) => {
		const env = getEnv();
		const data = await request.formData();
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
			return fail(400, { step: 'client', issues, values: { clientId: field(data, 'clientId') } });
		}
		if (Object.keys(changes).length > 0) getSettings().set(changes);
		goNext('client');
	},

	signIn: async (event: RequestEvent) => {
		const env = getEnv();
		if (!loginReady(env)) {
			return fail(400, {
				step: 'owner',
				error: 'Finish the Pocket ID server and login client steps first.'
			});
		}
		let url: URL;
		try {
			url = await beginLogin(event, stepUrl('owner'), { setup: true });
		} catch (err) {
			const error = err instanceof Error ? err.message : 'The sign-in did not start.';
			return fail(400, { step: 'owner', error });
		}
		// The URL comes from the Pocket ID discovery document, not from the request.
		redirect(303, url, { external: true });
	},

	saveOwner: ({ locals }) => {
		if (!ownerOf(locals.user, getEnv())) {
			return fail(400, { step: 'owner', error: 'Sign in with Pocket ID first.' });
		}
		goNext('owner');
	},

	generateMcpToken: () => {
		const env = getEnv();
		if (env.sources.MCP_API_TOKEN === 'env') {
			return fail(400, { step: 'connector', error: 'MCP_API_TOKEN is set by an env var.' });
		}
		const token = generateSecret();
		getSettings().set({ MCP_API_TOKEN: token });
		return { step: 'connector', newToken: token };
	},

	removeMcpToken: () => {
		const env = getEnv();
		if (env.sources.MCP_API_TOKEN === 'env') {
			return fail(400, { step: 'connector', error: 'MCP_API_TOKEN is set by an env var.' });
		}
		getSettings().set({ MCP_API_TOKEN: null });
		return { step: 'connector', removed: true };
	},

	finish: ({ locals, cookies }) => {
		const env = getEnv();
		const store = getSettings();
		if (!isSetupComplete(store)) {
			if (!env.devAuthBypass && (!loginReady(env) || !ownerOf(locals.user, env))) {
				return fail(400, {
					step: 'done',
					error: 'Sign in with Pocket ID first, on the sign-in step. Then you can finish.'
				});
			}
			finishSetup(store);
		}
		cookies.delete(SETUP_COOKIE, setupCookieOptions(env));
		redirect(303, stepUrl('done'));
	}
};
