// The one place that reads process.env. Server code calls getEnv(). It does not use $env,
// because the import script and the tests run outside SvelteKit.

import path from 'node:path';

export interface Env {
	/** Path of the SQLite file. */
	databasePath: string;
	/** Directory that holds the photo files. */
	photosDir: string;
	/** Directory that holds the drizzle migration files. */
	migrationsDir: string;
	/** Public origin of the app, no trailing slash. Example: https://fitcheck.example.com */
	origin: string;
	/** True when DEV_AUTH_BYPASS=1. The web UI and /mcp then accept every request. */
	devAuthBypass: boolean;
	/** Secret that signs the session cookie. Null when not set. */
	sessionSecret: string | null;
	oidc: {
		/** Issuer URL of Pocket ID, no trailing slash. Null when not set. */
		issuer: string | null;
		clientId: string | null;
		clientSecret: string | null;
		/** Pocket ID user ids (the `sub` claim) that can use the app. Empty: every user can. */
		allowedSubs: string[];
		/** OIDC_ALLOW_ANY_USER=1. Without it, an empty allowedSubs list lets nobody in. */
		allowAnyUser: boolean;
	};
	mcp: {
		/** Static bearer token for /mcp. Null when not set. */
		apiToken: string | null;
		/** The `resource` value of /mcp. Default: `${origin}/mcp`. */
		resource: string;
		/** `aud` values that /mcp accepts in an OAuth access token. Default: [resource]. */
		audiences: string[];
		/** Scopes that the 401 response asks the client to request. Default: ["openid"]. */
		scopes: string[];
	};
}

function text(source: NodeJS.ProcessEnv, name: string): string | null {
	const value = source[name]?.trim();
	return value ? value : null;
}

function list(source: NodeJS.ProcessEnv, name: string, separator: RegExp): string[] {
	return (text(source, name) ?? '')
		.split(separator)
		.map((part) => part.trim())
		.filter(Boolean);
}

const MIN_SESSION_SECRET_LENGTH = 32;

/** True when the host of `origin` is this machine. The dev bypass is permitted only then. */
function isLocalOrigin(origin: string): boolean {
	try {
		const host = new URL(origin).hostname;
		return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
	} catch {
		return false;
	}
}

const stripSlash = (value: string) => value.replace(/\/+$/, '');

/** Reads the configuration from `source`. Throws when the configuration is not safe. */
export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
	const origin = stripSlash(text(source, 'ORIGIN') ?? 'http://localhost:5173');
	const devAuthBypass = source.DEV_AUTH_BYPASS === '1';
	if (devAuthBypass && source.NODE_ENV === 'production') {
		throw new Error('DEV_AUTH_BYPASS=1 is not permitted when NODE_ENV=production');
	}
	if (devAuthBypass && !isLocalOrigin(origin)) {
		throw new Error(
			`DEV_AUTH_BYPASS=1 is permitted only when ORIGIN is localhost. ORIGIN is ${origin}`
		);
	}
	const sessionSecret = text(source, 'SESSION_SECRET');
	if (sessionSecret && sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
		throw new Error(
			`SESSION_SECRET must have at least ${MIN_SESSION_SECRET_LENGTH} characters. Make one with: openssl rand -base64 32`
		);
	}
	const issuer = text(source, 'OIDC_ISSUER');
	const resource = stripSlash(text(source, 'MCP_RESOURCE') ?? `${origin}/mcp`);
	const audiences = list(source, 'MCP_OAUTH_AUDIENCE', /,/).map(stripSlash);
	const scopes = list(source, 'MCP_OAUTH_SCOPES', /[\s,]+/);
	return {
		databasePath: path.resolve(text(source, 'DATABASE_PATH') ?? 'data/fitcheck.db'),
		photosDir: path.resolve(text(source, 'PHOTOS_DIR') ?? 'data/photos'),
		migrationsDir: path.resolve(text(source, 'MIGRATIONS_DIR') ?? 'drizzle'),
		origin,
		devAuthBypass,
		sessionSecret,
		oidc: {
			issuer: issuer ? stripSlash(issuer) : null,
			clientId: text(source, 'OIDC_CLIENT_ID'),
			clientSecret: text(source, 'OIDC_CLIENT_SECRET'),
			allowedSubs: list(source, 'OIDC_ALLOWED_SUBS', /,/),
			allowAnyUser: source.OIDC_ALLOW_ANY_USER === '1'
		},
		mcp: {
			apiToken: text(source, 'MCP_API_TOKEN'),
			resource,
			audiences: audiences.length > 0 ? audiences : [resource],
			scopes: scopes.length > 0 ? scopes : ['openid']
		}
	};
}

let cached: Env | null = null;

/** The configuration of this process. Read one time, then cached. */
export function getEnv(): Env {
	cached ??= readEnv();
	return cached;
}

/** For tests only: drops the cached configuration, so the next getEnv() reads process.env again. */
export function resetEnvForTests(): void {
	cached = null;
}
