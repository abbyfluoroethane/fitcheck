// The settings screen: the look, the login settings, the Claude connector and the account.
// Each login setting links to its step of the setup wizard. The static MCP token actions are the
// same as in the wizard (src/lib/setup/actions.server.ts).

import { getEnv } from '#lib/server/env.ts';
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
		devAuthBypass: env.devAuthBypass
	};
};

export const actions: Actions = {
	generateMcpToken: () => settle(setup.generateMcpToken(deps(), generateSecret)),
	removeMcpToken: () => settle(setup.removeMcpToken(deps()))
};
