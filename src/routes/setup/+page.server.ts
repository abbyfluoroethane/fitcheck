// The setup wizard. Before setup is complete, src/hooks.server.ts lets a request in only with
// the setup token, its proof cookie or an owner session. After setup, it needs a normal session.
// Then /setup with no step goes to the settings screen, and /setup?step=<id> opens one step.
//
// The logic of each action is in src/lib/setup/actions.server.ts.

import { redirect, type RequestEvent } from '@sveltejs/kit';
import { beginLogin } from '#lib/server/auth.ts';
import { getEnv } from '#lib/server/env.ts';
import { checkIssuer } from '#lib/server/issuer-check.ts';
import { getSettings } from '#lib/server/settings.ts';
import {
	SETUP_COOKIE,
	generateSecret,
	isSetupComplete,
	setupCookieOptions,
	settingsView
} from '#lib/server/setup.ts';
import { SETTINGS_PATH } from '#lib/shell/nav.ts';
import * as setup from '#lib/setup/actions.server.ts';
import { settle } from '#lib/setup/settle.server.ts';
import { parseStep, stepUrl } from '#lib/setup/steps.ts';
import type { Actions, PageServerLoad } from './$types';

const deps = (): setup.SetupDeps => ({ env: getEnv(), store: getSettings() });

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.setupLocked) return { title: 'Setup', locked: true as const };
	const env = getEnv();
	const complete = isSetupComplete(getSettings());
	const step = parseStep(url.searchParams.get('step'));
	if (!step && complete) redirect(303, SETTINGS_PATH);
	return {
		title: 'Setup',
		locked: false as const,
		complete,
		step: step ?? 'welcome',
		origin: env.origin,
		requestOrigin: url.origin,
		callbackUrl: `${env.origin}/auth/callback`,
		mcpUrl: env.mcp.resource,
		settings: settingsView(env),
		owner: setup.ownerOf(locals.user, env),
		loginReady: setup.loginReady(env),
		devAuthBypass: env.devAuthBypass
	};
};

export const actions: Actions = {
	next: async ({ request }) => settle(setup.next(await request.formData())),

	testIssuer: async ({ request }) =>
		settle(await setup.testIssuer(deps(), await request.formData(), checkIssuer)),

	saveIssuer: async ({ request }) =>
		settle(await setup.saveIssuer(deps(), await request.formData(), checkIssuer)),

	saveClient: async ({ request }) => settle(setup.saveClient(deps(), await request.formData())),

	signIn: async (event: RequestEvent) => {
		const refusal = setup.signInRefusal(getEnv());
		if (refusal) return settle(refusal);
		let url: URL;
		try {
			url = await beginLogin(event, stepUrl('owner'), { setup: true });
		} catch (err) {
			const error = err instanceof Error ? err.message : 'The sign-in did not start.';
			return settle({ kind: 'fail', data: { step: 'owner', error } });
		}
		// The URL comes from the Pocket ID discovery document, not from the request.
		redirect(303, url, { external: true });
	},

	saveOwner: ({ locals }) => settle(setup.saveOwner(deps(), locals.user)),

	generateMcpToken: () => settle(setup.generateMcpToken(deps(), generateSecret)),

	removeMcpToken: () => settle(setup.removeMcpToken(deps())),

	finish: ({ locals, cookies }) => {
		const env = getEnv();
		const outcome = setup.finish({ env, store: getSettings() }, locals.user);
		if (outcome.kind === 'redirect') cookies.delete(SETUP_COOKIE, setupCookieOptions(env));
		return settle(outcome);
	}
};
