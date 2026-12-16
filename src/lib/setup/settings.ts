// What the settings screen shows of each login setting. Client and server.

import type { SetupStepId } from './steps';

/** Where a setting came from. The same values as SettingSource in src/lib/server/env.ts. */
export type Source = 'env' | 'stored' | 'default';

/** What the browser gets of one setting. A secret has no value. See settingsView. */
export interface SettingInfo {
	source: Source;
	value: string | null;
	saved: boolean;
}

/** The short label of a source. */
export function sourceLabel(source: Source): string {
	if (source === 'env') return 'From env var';
	if (source === 'stored') return 'Saved';
	return 'Not set';
}

/**
 * The text of the Badge next to a setting, or null for no badge. A setting that is not set shows
 * "Not set" as its value, so a badge would say it two times.
 */
export const sourceBadge = (source: Source): string | null =>
	source === 'default' ? null : sourceLabel(source);

export interface SettingRow {
	id: string;
	label: string;
	/** The text to show. Never a secret. */
	value: string;
	source: Source;
	/** The wizard step that changes it. */
	step: SetupStepId;
}

export interface LoginRowsInput {
	origin: string;
	issuer: SettingInfo;
	clientId: SettingInfo;
	allowedSubs: SettingInfo;
	/** The name of the signed-in owner, or null. */
	ownerName: string | null;
}

/** The rows of the Login card. */
export function loginRows(input: LoginRowsInput): SettingRow[] {
	const owner =
		input.ownerName ??
		(input.allowedSubs.saved ? (input.allowedSubs.value ?? 'Saved') : 'No admin');
	return [
		// ORIGIN comes from the env or its default. The server reads it at start.
		{ id: 'origin', label: 'Public URL', value: input.origin, source: 'env', step: 'origin' },
		{
			id: 'issuer',
			label: 'Pocket ID server',
			value: input.issuer.value ?? 'Not set',
			source: input.issuer.source,
			step: 'issuer'
		},
		{
			id: 'clientId',
			label: 'Client ID',
			value: input.clientId.value ?? 'Not set',
			source: input.clientId.source,
			step: 'client'
		},
		{
			id: 'owner',
			label: 'Admins',
			value: owner,
			source: input.allowedSubs.source,
			step: 'owner'
		}
	];
}

/** The state of the static MCP token, in words. */
export function tokenState(token: SettingInfo): string {
	if (token.source === 'env') return 'Set by the MCP_API_TOKEN env var.';
	return token.saved ? 'A static token is saved.' : 'No static token. Claude uses OAuth.';
}
