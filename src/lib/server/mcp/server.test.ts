import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../testing/fakes';
import { TOOL_NAMES } from './schemas';
import { handleMcpRequest } from './server';

/** Sends one JSON-RPC request to the MCP server, as /mcp does. */
export async function rpc(
	services: ReturnType<typeof createFakeServices>,
	method: string,
	params?: unknown
): Promise<{ status: number; body: Record<string, unknown> }> {
	const response = await handleMcpRequest(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
		}),
		services
	);
	return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe('MCP server', () => {
	it('answers initialize in stateless JSON mode', async () => {
		const { status, body } = await rpc(createFakeServices(), 'initialize', {
			protocolVersion: '2025-06-18',
			capabilities: {},
			clientInfo: { name: 'test', version: '1' }
		});
		expect(status).toBe(200);
		expect(body.result).toMatchObject({ serverInfo: { name: 'fitcheck' } });
	});

	it('lists the seven tools', async () => {
		const { body } = await rpc(createFakeServices(), 'tools/list');
		const tools = (body.result as { tools: { name: string }[] }).tools;
		expect(tools.map((tool) => tool.name).sort()).toEqual([...TOOL_NAMES].sort());
	});

	it('rejects GET with 405', async () => {
		const response = await handleMcpRequest(
			new Request('http://localhost/mcp'),
			createFakeServices()
		);
		expect(response.status).toBe(405);
	});
});
