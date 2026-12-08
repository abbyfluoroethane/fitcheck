// The settings screen: the look, the login settings, the Claude connector and the account.
// Each login setting links to its step of the setup wizard. The static MCP token actions are the
// same as in the wizard (src/lib/setup/actions.server.ts). The connected MCP clients come from
// src/lib/server/oauth.ts.

import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { getEnv } from '#lib/server/env.ts';
import { listConnections, revokeConnection } from '#lib/server/oauth.ts';
import { getSettings } from '#lib/server/settings.ts';
import { generateSecret, settingsView } from '#lib/server/setup.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import * as setup from '#lib/setup/actions.server.ts';
import { settle } from '#lib/setup/settle.server.ts';
import type { Actions, PageServerLoad } from './$types';

const deps = (): setup.SetupDeps => ({ env: getEnv(), store: getSettings() });

export const load: PageServerLoad = ({ locals }) => {
	const env = getEnv();
	const meta: PageMeta = { title: 'Settings', crumbs: [{ label: 'Settings' }] };
	return {
		...meta,
		origin: env.origin,
		mcpUrl: env.mcp.resource,
		settings: settingsView(env),
		owner: setup.ownerOf(locals.user, env),
		connections: listConnections({ db: getDb() }),
		devAuthBypass: env.devAuthBypass
	};
};

export const actions: Actions = {
	generateMcpToken: () => settle(setup.generateMcpToken(deps(), generateSecret)),
	removeMcpToken: () => settle(setup.removeMcpToken(deps())),
	disconnect: async ({ request }) => {
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || !revokeConnection({ db: getDb() }, id)) {
			return fail(404, { error: 'That connection is already gone.' });
		}
		return { disconnected: true };
	}
};
