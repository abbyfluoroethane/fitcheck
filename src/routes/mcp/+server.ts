// The MCP endpoint. Auth first, then the SDK. A request that is not accepted must get an HTTP
// 401 here, before the SDK runs: Claude starts the sign-in only on a 401 with WWW-Authenticate.

import type { RequestHandler } from './$types';
import { handleMcpRequest } from '#lib/server/mcp/server.ts';
import { authenticateMcpRequest, mcpAuthErrorResponse } from '#lib/server/mcp-auth.ts';
import { getServices } from '#lib/server/services.ts';

const handler: RequestHandler = async ({ request }) => {
	const auth = await authenticateMcpRequest(request);
	if (!auth.ok) return mcpAuthErrorResponse(auth);
	return handleMcpRequest(request, getServices(auth.principal.subject));
};

export const GET = handler;
export const POST = handler;
export const DELETE = handler;
