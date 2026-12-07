// The "Test" button of the Pocket ID step: reads the OpenID Connect discovery document of an
// issuer and checks what fitcheck and Claude need from it.

const DISCOVERY_TIMEOUT_MS = 5000;

export type IssuerCheckReason =
	| 'invalid_url'
	| 'unreachable'
	| 'http_status'
	| 'not_json'
	| 'issuer_mismatch'
	| 'missing_endpoints'
	| 'no_pkce_s256';

export type IssuerCheckResult =
	| { ok: true; issuer: string; message: string }
	| { ok: false; reason: IssuerCheckReason; message: string };

const fail = (reason: IssuerCheckReason, message: string): IssuerCheckResult => ({
	ok: false,
	reason,
	message
});

/** The issuer URL as fitcheck stores it: trimmed, no trailing slash. Null when not http(s). */
export function normalizeIssuer(value: string): string | null {
	const trimmed = value.trim().replace(/\/+$/, '');
	try {
		const url = new URL(trimmed);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		if (url.search || url.hash) return null;
		return trimmed;
	} catch {
		return null;
	}
}

const REQUIRED_ENDPOINTS = ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const;

/**
 * Fetches `<issuer>/.well-known/openid-configuration` and checks it. It does not throw.
 * `fetchFn` replaces the global fetch. Tests use it to need no network.
 */
export async function checkIssuer(
	value: string,
	fetchFn: typeof fetch = fetch
): Promise<IssuerCheckResult> {
	const issuer = normalizeIssuer(value);
	if (!issuer) {
		return fail(
			'invalid_url',
			'Type a full URL that starts with https://, for example https://id.example.com.'
		);
	}
	const url = `${issuer}/.well-known/openid-configuration`;
	let response: Response;
	try {
		response = await fetchFn(url, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS)
		});
	} catch (error) {
		const timedOut = error instanceof Error && error.name === 'TimeoutError';
		return fail(
			'unreachable',
			timedOut
				? `${url} did not answer in ${DISCOVERY_TIMEOUT_MS / 1000} seconds. Make sure the fitcheck server can reach Pocket ID.`
				: `The fitcheck server could not reach ${url}. Check the URL, and make sure the fitcheck server can reach Pocket ID.`
		);
	}
	if (!response.ok) {
		return fail(
			'http_status',
			`${url} answered HTTP ${response.status}. Check that the URL is the Pocket ID address, with no extra path.`
		);
	}
	let metadata: Record<string, unknown>;
	try {
		const parsed: unknown = await response.json();
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
			throw new Error('not an object');
		metadata = parsed as Record<string, unknown>;
	} catch {
		return fail(
			'not_json',
			`${url} did not send JSON. Something else answers at this URL. Check that it is the Pocket ID address.`
		);
	}
	const stated = typeof metadata.issuer === 'string' ? metadata.issuer.replace(/\/+$/, '') : null;
	if (stated !== issuer) {
		return fail(
			'issuer_mismatch',
			stated
				? `Pocket ID calls itself ${stated}, not ${issuer}. Use ${stated}, or fix the public URL in the Pocket ID config.`
				: 'The discovery document has no issuer value.'
		);
	}
	const missing = REQUIRED_ENDPOINTS.filter((name) => typeof metadata[name] !== 'string');
	if (missing.length > 0) {
		return fail(
			'missing_endpoints',
			`The discovery document has no ${missing.join(', ')}. fitcheck needs these to sign you in.`
		);
	}
	const methods = Array.isArray(metadata.code_challenge_methods_supported)
		? metadata.code_challenge_methods_supported
		: [];
	if (!methods.includes('S256')) {
		return fail(
			'no_pkce_s256',
			'This server does not list PKCE with S256. fitcheck and Claude need it. Update Pocket ID.'
		);
	}
	return { ok: true, issuer, message: `Pocket ID answers at ${issuer}.` };
}
