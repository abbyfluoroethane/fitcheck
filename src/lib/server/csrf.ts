// The cross-site form check. SvelteKit has the same check built in, but it runs before the hooks
// and cannot skip a path. The OAuth token endpoint must take form posts from Claude's servers,
// which send no Origin header. So vite.config.ts turns the built-in check off
// (csrf.trustedOrigins ['*']) and hooks.server.ts runs this one, with that one path left open.
// The rule is the one in @sveltejs/kit/src/runtime/server/csrf.js.

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];

/**
 * Paths that take form posts from other origins. They read no cookie, so a forged post gains
 * nothing.
 */
const CROSS_SITE_FORM_PATHS = new Set(['/oauth/token']);

/** True when a browser could send this request from another site without a CORS preflight. */
function canSkipPreflight(request: Request): boolean {
	const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
	return !type || FORM_TYPES.includes(type) || type === 'text/ping';
}

/** True when the request is a cross-site form post that must be refused. */
export function isCrossSiteForm(request: Request, pathname: string, origin: string): boolean {
	if (CROSS_SITE_FORM_PATHS.has(pathname)) return false;
	return (
		MUTATING.has(request.method) &&
		canSkipPreflight(request) &&
		request.headers.get('origin') !== origin
	);
}
