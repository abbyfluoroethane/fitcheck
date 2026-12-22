// The MCP server over Streamable HTTP, in stateless mode: each HTTP request gets a new server
// and a new transport, and the response is plain JSON (no SSE stream, no session id).
// Short tool calls make sessions unnecessary. Each request gets the services of its user.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { Services } from '../services';
import { registerTools } from './tools';

export const SERVER_INFO = { name: 'fitcheck', version: '0.1.0' } as const;

export const SERVER_INSTRUCTIONS =
	'fitcheck is the catalog of the clothes that the signed-in user owns. Use search_items or list_sections to find items. ' +
	'Items come in groups: a base item (name, brand, model) with variants that differ in color, size and status. ' +
	'Use get_item to see one item with its photo. Use contact_sheet to see many items in one image. ' +
	'Each variant is in one location. search_items looks at the current location of the profile, unless you ask for another. ' +
	'list_locations lists the locations. Every item says its wear: clean or dirty. Do not put a dirty item in an outfit ' +
	'unless the user asks. When the user says they wore something, call set_wear with dirty.';

/** Makes an MCP server with all tools registered. */
export function createMcpServer(services: Services): McpServer {
	const server = new McpServer(SERVER_INFO, { instructions: SERVER_INSTRUCTIONS });
	registerTools(server, services);
	return server;
}

/**
 * Answers one HTTP request to /mcp. The caller does the auth first (mcp-auth.ts).
 * POST carries JSON-RPC. GET and DELETE get 405, because there are no streams or sessions.
 */
export async function handleMcpRequest(request: Request, services: Services): Promise<Response> {
	if (request.method !== 'POST') {
		return new Response(
			JSON.stringify({
				jsonrpc: '2.0',
				error: { code: -32000, message: 'Method not allowed' },
				id: null
			}),
			{ status: 405, headers: { allow: 'POST', 'content-type': 'application/json' } }
		);
	}
	const server = createMcpServer(services);
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});
	await server.connect(transport);
	try {
		return await transport.handleRequest(request);
	} finally {
		// With enableJsonResponse the response is complete here, so the server can close.
		void server.close();
	}
}
