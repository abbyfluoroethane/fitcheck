import { describe, expect, it } from 'vitest';
import { checkIssuer, normalizeIssuer } from './issuer-check';

const issuer = 'https://id.example.com';
const good = {
	issuer,
	authorization_endpoint: `${issuer}/authorize`,
	token_endpoint: `${issuer}/api/oidc/token`,
	jwks_uri: `${issuer}/.well-known/jwks.json`,
	code_challenge_methods_supported: ['plain', 'S256']
};

/** A fetch that answers with `body` (JSON when it is not a string). */
function answer(body: unknown, status = 200): typeof fetch {
	return () =>
		Promise.resolve(
			new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
		);
}

describe('checkIssuer', () => {
	it('passes a good discovery document and asks the right URL', async () => {
		let asked = '';
		const fetchFn = ((url: string) => {
			asked = url;
			return Promise.resolve(Response.json(good));
		}) as typeof fetch;
		const result = await checkIssuer(`${issuer}/`, fetchFn);
		expect(result).toMatchObject({ ok: true, issuer });
		expect(asked).toBe(`${issuer}/.well-known/openid-configuration`);
	});

	it('refuses a URL that is not http(s)', async () => {
		expect(await checkIssuer('id.example.com', answer(good))).toMatchObject({
			ok: false,
			reason: 'invalid_url'
		});
		expect(await checkIssuer('ftp://id.example.com', answer(good))).toMatchObject({
			reason: 'invalid_url'
		});
	});

	it('reports an unreachable server', async () => {
		const fetchFn = (() => Promise.reject(new TypeError('fetch failed'))) as typeof fetch;
		const result = await checkIssuer(issuer, fetchFn);
		expect(result).toMatchObject({ ok: false, reason: 'unreachable' });
		expect(result.message).toContain(issuer);
	});

	it('reports a timeout as unreachable', async () => {
		const timeout = new DOMException('timed out', 'TimeoutError');
		const result = await checkIssuer(issuer, () => Promise.reject(timeout));
		expect(result).toMatchObject({ ok: false, reason: 'unreachable' });
		expect(result.message).toMatch(/did not answer/);
	});

	it('reports an HTTP error status', async () => {
		const result = await checkIssuer(issuer, answer('nope', 404));
		expect(result).toMatchObject({ ok: false, reason: 'http_status' });
		expect(result.message).toContain('404');
	});

	it('reports a body that is not JSON', async () => {
		expect(await checkIssuer(issuer, answer('<html>hi</html>'))).toMatchObject({
			ok: false,
			reason: 'not_json'
		});
		expect(await checkIssuer(issuer, answer('[1, 2]'))).toMatchObject({ reason: 'not_json' });
	});

	it('reports an issuer mismatch with both values', async () => {
		const result = await checkIssuer(
			issuer,
			answer({ ...good, issuer: 'https://other.example.com' })
		);
		expect(result).toMatchObject({ ok: false, reason: 'issuer_mismatch' });
		expect(result.message).toContain('https://other.example.com');
		expect(result.message).toContain(issuer);
	});

	it('reports missing endpoints by name', async () => {
		const partial: Partial<typeof good> = { ...good };
		delete partial.token_endpoint;
		delete partial.jwks_uri;
		const result = await checkIssuer(issuer, answer(partial));
		expect(result).toMatchObject({ ok: false, reason: 'missing_endpoints' });
		expect(result.message).toContain('token_endpoint');
		expect(result.message).toContain('jwks_uri');
	});

	it('reports no PKCE with S256', async () => {
		expect(
			await checkIssuer(issuer, answer({ ...good, code_challenge_methods_supported: ['plain'] }))
		).toMatchObject({ ok: false, reason: 'no_pkce_s256' });
		const none: Partial<typeof good> = { ...good };
		delete none.code_challenge_methods_supported;
		expect(await checkIssuer(issuer, answer(none))).toMatchObject({ reason: 'no_pkce_s256' });
	});
});

describe('normalizeIssuer', () => {
	it('trims and drops the trailing slash', () => {
		expect(normalizeIssuer(' https://id.example.com/ ')).toBe('https://id.example.com');
		expect(normalizeIssuer('https://id.example.com/?x=1')).toBeNull();
	});
});
