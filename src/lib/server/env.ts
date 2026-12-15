// The one place that reads process.env. Server code calls getEnv(). It does not use $env,
// because the import script and the tests run outside SvelteKit.
//
// Two layers:
// - The base env (getBaseEnv) comes from env vars only: paths, ORIGIN, DEV_AUTH_BYPASS,
//   SETUP_TOKEN. The server needs it before the database opens.
// - The effective env (getEnv) adds the settings in SETTING_KEYS. Each one comes from its env
//   var, or else from the `setting` table that the setup wizard writes. An env var always wins.

import path from 'node:path';

/** Settings that the setup wizard can store in the database. An env var with the same name wins. */
export const SETTING_KEYS = [
	'OIDC_ISSUER',
	'OIDC_CLIENT_ID',
	'OIDC_CLIENT_SECRET',
	'OIDC_ALLOWED_SUBS',
	'OIDC_ALLOW_ANY_USER',
	'SESSION_SECRET',
	'MCP_API_TOKEN'
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
/** Secret settings. The UI never shows their values. */
export const SECRET_SETTING_KEYS: readonly SettingKey[] = [
	'OIDC_CLIENT_SECRET',
	'SESSION_SECRET',
	'MCP_API_TOKEN'
];
/** Where a setting came from: an env var, the database, or neither. */
export type SettingSource = 'env' | 'stored' | 'default';
/** Stored settings, by key. Keys that are not in SETTING_KEYS are ignored. */
export type StoredSettings = Readonly<Record<string, string | undefined>>;

/** Config that comes from env vars only. The server needs it before the database opens. */
export interface BaseEnv {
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
	/** SETUP_TOKEN. Null when not set: the server then makes a new token at each start. */
	setupToken: string | null;
	/**
	 * REMBG_URL: base URL of a rembg server, for example http://rembg:7000. Null when not set:
	 * photos then keep their background.
	 */
	rembgUrl: string | null;
	/** REMBG_MODEL: the rembg model name. Null: DEFAULT_REMBG_MODEL (photos/background.ts). */
	rembgModel: string | null;
}

/** The effective config: the base env, then each setting from its env var or the database. */
export interface Env extends BaseEnv {
	/** Secret that signs the session cookie. Null when not set. */
	sessionSecret: string | null;
	oidc: {
		/** Issuer URL of Pocket ID (web login only), no trailing slash. Null when not set. */
		issuer: string | null;
		clientId: string | null;
		clientSecret: string | null;
		/**
		 * Pocket ID user ids (the `sub` claim) of the admins. Admins can always sign in, and only
		 * admins can change the settings. The first one also owns the items from before multi-user support.
		 */
		allowedSubs: string[];
		/**
		 * OIDC_ALLOW_ANY_USER=1: every Pocket ID user can sign in and gets their own wardrobe.
		 * Without it, only the admins can sign in.
		 */
		allowAnyUser: boolean;
	};
	mcp: {
		/** Static bearer token for /mcp. Null when not set. */
		apiToken: string | null;
		/** The `resource` value of /mcp. Default: `${origin}/mcp`. */
		resource: string;
	};
	/** Where each setting came from. */
	sources: Record<SettingKey, SettingSource>;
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

const MIN_SETUP_TOKEN_LENGTH = 22;

/** Reads the base env from `source`. Throws when the configuration is not safe. */
export function readBaseEnv(source: NodeJS.ProcessEnv = process.env): BaseEnv {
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
	const setupToken = text(source, 'SETUP_TOKEN');
	if (setupToken && setupToken.length < MIN_SETUP_TOKEN_LENGTH) {
		throw new Error(
			`SETUP_TOKEN must have at least ${MIN_SETUP_TOKEN_LENGTH} characters. Or remove it, and the server makes one.`
		);
	}
	const rembgUrl = text(source, 'REMBG_URL');
	if (rembgUrl && !/^https?:\/\//.test(rembgUrl)) {
		throw new Error(`REMBG_URL must start with http:// or https://. It is ${rembgUrl}`);
	}
	return {
		databasePath: path.resolve(text(source, 'DATABASE_PATH') ?? 'data/fitcheck.db'),
		photosDir: path.resolve(text(source, 'PHOTOS_DIR') ?? 'data/photos'),
		migrationsDir: path.resolve(text(source, 'MIGRATIONS_DIR') ?? 'drizzle'),
		origin,
		devAuthBypass,
		setupToken,
		rembgUrl: rembgUrl ? stripSlash(rembgUrl) : null,
		rembgModel: text(source, 'REMBG_MODEL')
	};
}

/** Gives the source of each setting. A non-empty env var wins over a stored value. */
export function settingSources(
	source: NodeJS.ProcessEnv = process.env,
	stored: StoredSettings = {}
): Record<SettingKey, SettingSource> {
	const sources = {} as Record<SettingKey, SettingSource>;
	for (const key of SETTING_KEYS) {
		sources[key] = text(source, key) ? 'env' : stored[key]?.trim() ? 'stored' : 'default';
	}
	return sources;
}

/**
 * Reads the effective configuration: the base env from `source`, and each setting from its env
 * var or else from `stored`. Throws when the configuration is not safe.
 */
export function readEnv(source: NodeJS.ProcessEnv = process.env, stored: StoredSettings = {}): Env {
	const base = readBaseEnv(source);
	const sources = settingSources(source, stored);
	// One source to read from: each setting from the place that wins.
	const merged: NodeJS.ProcessEnv = { ...source };
	for (const key of SETTING_KEYS) {
		if (sources[key] === 'stored') merged[key] = stored[key];
	}
	const sessionSecret = text(merged, 'SESSION_SECRET');
	if (sessionSecret && sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
		throw new Error(
			`SESSION_SECRET must have at least ${MIN_SESSION_SECRET_LENGTH} characters. Make one with: openssl rand -base64 32`
		);
	}
	const issuer = text(merged, 'OIDC_ISSUER');
	const resource = stripSlash(text(merged, 'MCP_RESOURCE') ?? `${base.origin}/mcp`);
	return {
		...base,
		sessionSecret,
		oidc: {
			issuer: issuer ? stripSlash(issuer) : null,
			clientId: text(merged, 'OIDC_CLIENT_ID'),
			clientSecret: text(merged, 'OIDC_CLIENT_SECRET'),
			allowedSubs: list(merged, 'OIDC_ALLOWED_SUBS', /,/),
			allowAnyUser: merged.OIDC_ALLOW_ANY_USER === '1'
		},
		mcp: {
			apiToken: text(merged, 'MCP_API_TOKEN'),
			resource
		},
		sources
	};
}

let cachedBase: BaseEnv | null = null;
let cached: Env | null = null;
let storedReader: (() => StoredSettings) | null = null;

/** The base env of this process: env vars only. Read one time, then cached. */
export function getBaseEnv(): BaseEnv {
	cachedBase ??= readBaseEnv();
	return cachedBase;
}

/**
 * The effective configuration of this process: env vars, then stored settings. Cached until
 * the stored settings change (invalidateEnv).
 */
export function getEnv(): Env {
	cached ??= readEnv(process.env, storedReader?.() ?? {});
	return cached;
}

/** Tells getEnv where to read the stored settings. src/lib/server/settings.ts calls it. */
export function useStoredSettings(reader: (() => StoredSettings) | null): void {
	storedReader = reader;
	cached = null;
}

/** Drops the cached effective configuration. Call it after a stored setting changes. */
export function invalidateEnv(): void {
	cached = null;
}

/** For tests only: drops the cached configuration and the stored settings reader. */
export function resetEnvForTests(): void {
	cached = null;
	cachedBase = null;
	storedReader = null;
}
