// Checks of the public URL (ORIGIN) for the setup wizard. Client and server.

export interface OriginWarning {
	kind: 'mismatch' | 'http';
	message: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Warnings about ORIGIN. `browserOrigin` is the origin of the page in the browser
 * (location.origin), or null when it is not known.
 */
export function originWarnings(origin: string, browserOrigin: string | null): OriginWarning[] {
	const warnings: OriginWarning[] = [];
	if (browserOrigin && browserOrigin.replace(/\/+$/, '') !== origin) {
		warnings.push({
			kind: 'mismatch',
			message: `Your browser is on ${browserOrigin}, but ORIGIN is ${origin}. Sign-in cookies and the Pocket ID callback work only on ORIGIN. Open fitcheck at ${origin}, or set ORIGIN to the address you use and start the server again.`
		});
	}
	let url: URL | null = null;
	try {
		url = new URL(origin);
	} catch {
		// readBaseEnv already gives a usable origin. Nothing to add.
	}
	if (url && url.protocol === 'http:' && !LOCAL_HOSTS.has(url.hostname)) {
		warnings.push({
			kind: 'http',
			message:
				'ORIGIN uses http, not https. Claude connects only over https, and your sign-in is not safe on an open network. Put fitcheck behind a reverse proxy with https.'
		});
	}
	return warnings;
}
