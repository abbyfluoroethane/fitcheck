// The settings screen: the look, the locations, the Claude connector, the account and, for admins, the server
// (login settings and users). The login settings open an editor on this screen. Their actions and
// the static MCP token actions are the same as in the wizard (src/lib/setup/actions.server.ts),
// but a save stays on this screen. The connected MCP clients come from src/lib/server/oauth.ts.
//
// Every user sees the look, their own connections and their account. Only admins
// (OIDC_ALLOWED_SUBS) see and change the login, the users and the static token.

import { fail } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/auth.ts';
import { getDb } from '#lib/server/db/index.ts';
import { getEnv } from '#lib/server/env.ts';
import { checkIssuer } from '#lib/server/issuer-check.ts';
import { listConnections, revokeConnection } from '#lib/server/oauth.ts';
import { servicesOf } from '#lib/server/services.ts';
import { getSettings } from '#lib/server/settings.ts';
import { generateSecret, settingsView } from '#lib/server/setup.ts';
import { listUsers } from '#lib/server/users.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import * as setup from '#lib/setup/actions.server.ts';
import { settle } from '#lib/setup/settle.server.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { runLocationAction, type LocationAction } from './location-actions';

const deps = (): setup.SetupDeps => ({ env: getEnv(), store: getSettings() });

const adminOnly = () => fail(403, { error: 'Only an admin can change this.' });

/** The wizard goes on to the next step after a save. The settings screen stays. */
function stay(outcome: setup.SetupOutcome, step: string): setup.SetupOutcome {
	return outcome.kind === 'redirect' ? { kind: 'data', data: { step, saved: true } } : outcome;
}

/** Runs one location action. The locations come again from the app layout after it. */
async function location(action: LocationAction, { request, locals }: RequestEvent) {
	const result = await runLocationAction(
		servicesOf(locals.user).locations,
		action,
		await request.formData()
	);
	return result.ok ? result : fail(400, result);
}

export const load: PageServerLoad = ({ locals }) => {
	const env = getEnv();
	const meta: PageMeta = { title: 'Settings', crumbs: [{ label: 'Settings' }] };
	const user = locals.user;
	const admin = user !== null && isAdmin(user.sub, env);
	return {
		...meta,
		origin: env.origin,
		callbackUrl: `${env.origin}/auth/callback`,
		mcpUrl: env.mcp.resource,
		user,
		isAdmin: admin,
		settings: admin ? settingsView(env) : null,
		owner: setup.ownerOf(user, env),
		users: admin
			? listUsers(getDb()).map((row) => ({
					id: row.id,
					name: row.name,
					email: row.email,
					lastSeenAt: row.lastSeenAt,
					isAdmin: isAdmin(row.id, env)
				}))
			: [],
		allowAnyUser: { value: env.oidc.allowAnyUser, source: env.sources.OIDC_ALLOW_ANY_USER },
		connections: user ? listConnections({ db: getDb() }, user.sub) : [],
		devAuthBypass: env.devAuthBypass
	};
};

export const actions: Actions = {
	createLocation: (event) => location('createLocation', event),
	renameLocation: (event) => location('renameLocation', event),
	moveLocation: (event) => location('moveLocation', event),
	setDefault: (event) => location('setDefault', event),
	archiveLocation: (event) => location('archiveLocation', event),
	testIssuer: async ({ locals, request }) => {
		if (!setup.ownerOf(locals.user, getEnv())) return adminOnly();
		return settle(await setup.testIssuer(deps(), await request.formData(), checkIssuer));
	},
	saveIssuer: async ({ locals, request }) => {
		if (!setup.ownerOf(locals.user, getEnv())) return adminOnly();
		const outcome = await setup.saveIssuer(deps(), await request.formData(), checkIssuer);
		return settle(stay(outcome, 'issuer'));
	},
	saveClient: async ({ locals, request }) => {
		if (!setup.ownerOf(locals.user, getEnv())) return adminOnly();
		return settle(stay(setup.saveClient(deps(), await request.formData()), 'client'));
	},
	generateMcpToken: ({ locals }) => {
		if (!setup.ownerOf(locals.user, getEnv())) return adminOnly();
		return settle(setup.generateMcpToken(deps(), generateSecret));
	},
	removeMcpToken: ({ locals }) => {
		if (!setup.ownerOf(locals.user, getEnv())) return adminOnly();
		return settle(setup.removeMcpToken(deps()));
	},
	setAllowAnyUser: async ({ locals, request }) => {
		const env = getEnv();
		if (!setup.ownerOf(locals.user, env)) return adminOnly();
		if (env.sources.OIDC_ALLOW_ANY_USER === 'env') {
			return fail(400, { error: 'OIDC_ALLOW_ANY_USER is set by an env var. Change it there.' });
		}
		const on = (await request.formData()).get('allowAnyUser') === 'on';
		getSettings().set({ OIDC_ALLOW_ANY_USER: on ? '1' : '0' });
		return { allowAnyUserSaved: true };
	},
	disconnect: async ({ request, locals }) => {
		const id = Number((await request.formData()).get('id'));
		const user = locals.user;
		if (!user || !Number.isInteger(id) || !revokeConnection({ db: getDb() }, id, user.sub)) {
			return fail(404, { error: 'That connection is already gone.' });
		}
		return { disconnected: true };
	}
};
