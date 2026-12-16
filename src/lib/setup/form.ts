// The shape of a setup action result, as the wizard screens read it. Client and server.

import type { SubmitFunction } from '$app/forms';

export interface SetupFormResult {
	/** The step that sent the form. */
	step?: string | null;
	/** One message for the whole step. */
	error?: string;
	/** Result of the issuer test. */
	check?: { ok: boolean; message: string; reason?: string };
	/** Field values to show again. Never a secret. */
	values?: Record<string, string>;
	/** One message per field. */
	issues?: Record<string, string>;
	/** A new static MCP token. The page shows it one time. */
	newToken?: string;
	/** True after the static MCP token was removed. */
	removed?: boolean;
	/** True after a setting was saved on the settings screen, which stays on the screen. */
	saved?: boolean;
	/** True after an MCP client was disconnected (settings screen). */
	disconnected?: boolean;
}

/** use:enhance that keeps what the user typed after a result. */
export const keepValues: SubmitFunction = () => {
	return async ({ update }) => {
		await update({ reset: false });
	};
};
