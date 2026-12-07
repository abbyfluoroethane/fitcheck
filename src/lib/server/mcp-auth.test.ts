import { describe, expect, it } from 'vitest';
import { readEnv } from './env';
import {
	authenticateMcpRequest,
	mcpAuthErrorResponse,
	protectedResourceMetadata
} from './mcp-auth';

const env = readEnv({
	ORIGIN: 'https://fitcheck.example.com/',
	OIDC_ISSUER: 'https://id.example.com/',
	MCP_API_TOKEN: 'secret-token'
});

const request = (authorization?: string) =>
	new Request('https://fitcheck.example.com/mcp', {
		method: 'POST',
		headers: authorization ? { authorization } : {}
	});

describe('MCP auth', () => {
	it('accepts the static token', async () => {
		const result = await authenticateMcpRequest(request('Bearer secret-token'), env);
		expect(result).toMatchObject({ ok: true, principal: { kind: 'static' } });
	});

	it('rejects a request with no token with 401 and a resource_metadata pointer', async () => {
		const result = await authenticateMcpRequest(request(), env);
		expect(result).toMatchObject({ ok: false, status: 401, error: null });
		if (result.ok) throw new Error('expected a failure');
		const response = mcpAuthErrorResponse(result, env);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			'Bearer resource_metadata="https://fitcheck.example.com/.well-known/oauth-protected-resource/mcp", scope="openid"'
		);
	});

	it('rejects a wrong token with invalid_token', async () => {
		const result = await authenticateMcpRequest(request('Bearer wrong'), env);
		expect(result).toMatchObject({ ok: false, status: 401, error: 'invalid_token' });
	});

	it('accepts every request with DEV_AUTH_BYPASS=1', async () => {
		const dev = readEnv({ DEV_AUTH_BYPASS: '1' });
		expect(await authenticateMcpRequest(request(), dev)).toMatchObject({
			ok: true,
			principal: { kind: 'dev' }
		});
	});

	it('describes /mcp as a protected resource of the issuer', () => {
		expect(protectedResourceMetadata(env)).toMatchObject({
			resource: 'https://fitcheck.example.com/mcp',
			authorization_servers: ['https://id.example.com'],
			scopes_supported: ['openid']
		});
	});
});
