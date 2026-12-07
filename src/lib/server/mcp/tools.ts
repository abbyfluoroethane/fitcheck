// The MCP tools. Work package C implements the handlers.
//
// Rules:
// - A handler calls only `services` (the item service and the photo service).
// - A handler does not throw for NotFoundError or ValidationError. It returns a result with
//   isError: true and the message as text.
// - get_item returns the photo as image content (base64 JPEG, mimeType image/jpeg), not a URL.
// - Tool outputs use snake_case field names.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Services } from '../services';
import {
	archiveItemShape,
	contactSheetShape,
	createItemShape,
	getItemShape,
	listSectionsShape,
	searchItemsShape,
	updateItemShape,
	type ToolName
} from './schemas';

const notImplemented = (name: ToolName): CallToolResult => ({
	isError: true,
	content: [{ type: 'text', text: `not implemented: ${name}` }]
});

/** Registers all seven tools on a server. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function registerTools(server: McpServer, services: Services): void {
	server.registerTool(
		'search_items',
		{
			title: 'Search items',
			description:
				'Find clothes in the wardrobe. Returns compact rows with no images. All filters combine with AND.',
			inputSchema: searchItemsShape,
			annotations: { readOnlyHint: true }
		},
		() => notImplemented('search_items')
	);

	server.registerTool(
		'get_item',
		{
			title: 'Get item',
			description:
				'Get all fields of one item, and its primary photo as an image that you can look at.',
			inputSchema: getItemShape,
			annotations: { readOnlyHint: true }
		},
		() => notImplemented('get_item')
	);

	server.registerTool(
		'contact_sheet',
		{
			title: 'Contact sheet',
			description:
				'Get one grid image of up to 20 items, each cell with a number and the item name, and a text list that maps each number to an item id. Give ids, or the same filters as search_items.',
			inputSchema: contactSheetShape,
			annotations: { readOnlyHint: true }
		},
		() => notImplemented('contact_sheet')
	);

	server.registerTool(
		'create_item',
		{
			title: 'Create item',
			description: 'Add an item to the wardrobe. Returns the new item.',
			inputSchema: createItemShape
		},
		() => notImplemented('create_item')
	);

	server.registerTool(
		'update_item',
		{
			title: 'Update item',
			description: 'Change fields of an item. Fields that are absent do not change.',
			inputSchema: updateItemShape,
			annotations: { idempotentHint: true }
		},
		() => notImplemented('update_item')
	);

	server.registerTool(
		'archive_item',
		{
			title: 'Archive item',
			description:
				'Archive an item that is no longer in the wardrobe. The item stays in the database. There is no delete.',
			inputSchema: archiveItemShape,
			annotations: { idempotentHint: true }
		},
		() => notImplemented('archive_item')
	);

	server.registerTool(
		'list_sections',
		{
			title: 'List sections',
			description: 'List the categories and their sections, with the count of items in each.',
			inputSchema: listSectionsShape,
			annotations: { readOnlyHint: true }
		},
		() => notImplemented('list_sections')
	);
}
