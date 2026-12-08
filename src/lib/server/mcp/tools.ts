// The MCP tools.
//
// Rules:
// - A handler calls only `services` (the item service and the photo service).
// - A handler does not throw for NotFoundError or ValidationError. It returns a result with
//   isError: true and the message as text.
// - get_item and contact_sheet return photos as image content (base64 JPEG, mimeType
//   image/jpeg), never as a URL. Claude can look at image content. It cannot open our URLs.
// - Tool outputs use snake_case field names. mappers.ts does all the name mapping.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { STATUS_LABELS, STATUSES } from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import { CONTACT_SHEET_MAX_ITEMS } from '../photos';
import type { Services } from '../services';
import {
	issuesText,
	toFilters,
	toItemCreate,
	toItemOutput,
	toItemUpdate,
	toSearchRow,
	toSectionsOutput
} from './mappers';
import {
	archiveItemShape,
	contactSheetShape,
	createItemShape,
	getItemShape,
	listSectionsShape,
	searchItemsShape,
	updateItemShape
} from './schemas';

const text = (value: string) => ({ type: 'text' as const, text: value });
const json = (value: unknown) => text(JSON.stringify(value));
const jpeg = (data: Buffer) => ({
	type: 'image' as const,
	data: data.toString('base64'),
	mimeType: 'image/jpeg'
});
const errorResult = (message: string): CallToolResult => ({
	isError: true,
	content: [text(message)]
});

/**
 * Runs a handler and turns service errors into tool errors. NotFoundError and ValidationError
 * keep their message. Other errors go to the server log, and the client gets a general message.
 */
async function guard(name: string, run: () => Promise<CallToolResult>): Promise<CallToolResult> {
	try {
		return await run();
	} catch (error) {
		if (error instanceof ValidationError) {
			return errorResult(`The input is not valid. ${issuesText(error.issues)}`);
		}
		if (error instanceof NotFoundError) {
			return errorResult(`${error.message}. Use search_items to find the right id.`);
		}
		console.error(`MCP tool ${name} failed`, error);
		return errorResult(`The tool ${name} failed on the server. Try again later.`);
	}
}

/** Registers all seven tools on a server. */
export function registerTools(server: McpServer, services: Services): void {
	const { items, photos } = services;

	server.registerTool(
		'search_items',
		{
			title: 'Search items',
			description:
				'Find clothes in the wardrobe by text, category, section, color, tag or status. ' +
				'All filters combine with AND. Returns compact JSON rows: no images and no notes. ' +
				'"total" is the count of all matches, "returned" is the count of rows in this result. ' +
				'To see what items look like, pass the ids to contact_sheet (many items) or get_item (one item).',
			inputSchema: searchItemsShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('search_items', async () => {
				const found = await items.search(toFilters(input, input.limit));
				const total = await items.count(toFilters(input));
				return {
					content: [json({ total, returned: found.length, items: found.map(toSearchRow) })]
				};
			})
	);

	server.registerTool(
		'get_item',
		{
			title: 'Get item',
			description:
				'Get all fields of one item (including notes and fit) and its primary photo as an image that you can look at. ' +
				'Use it to look closely at one item. To see many items, contact_sheet is cheaper.',
			inputSchema: getItemShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('get_item', async () => {
				const item = await items.get(input.id);
				if (!item) throw new NotFoundError('item', input.id);
				const content: CallToolResult['content'] = [json(toItemOutput(item))];
				const photo = await photos.readMcpJpeg(item.id);
				content.push(photo ? jpeg(photo) : text('This item has no photo.'));
				return { content };
			})
	);

	server.registerTool(
		'contact_sheet',
		{
			title: 'Contact sheet',
			description:
				`Get one grid image of the photos of up to ${CONTACT_SHEET_MAX_ITEMS} items, and a text list that maps each cell number to an item name and id. ` +
				'This is the cheap way to see many items at once, for example to compare or to pick an outfit. ' +
				'Give ids (for example from search_items), or the same filters as search_items. ' +
				`With filters, the sheet shows the first ${CONTACT_SHEET_MAX_ITEMS} matches. When you give ids, the filters do nothing.`,
			inputSchema: contactSheetShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('contact_sheet', async () => {
				const notes: string[] = [];
				let found;
				if (input.ids) {
					found = await items.getMany(input.ids);
					const known = new Set(found.map((item) => item.id));
					const unknown = [...new Set(input.ids)].filter((id) => !known.has(id));
					if (unknown.length > 0)
						notes.push(`Unknown ids, not on the sheet: ${unknown.join(', ')}.`);
					if (found.length === 0) {
						return errorResult(`${notes.join(' ')} Use search_items to find the right ids.`);
					}
				} else {
					found = await items.search(toFilters(input, CONTACT_SHEET_MAX_ITEMS));
					if (found.length === 0) {
						return { content: [text('No items match these filters. No sheet was made.')] };
					}
					const total = await items.count(toFilters(input));
					if (total > found.length) {
						notes.push(
							`${total} items match the filters. The sheet shows the first ${found.length}. ` +
								'Use narrower filters or give ids to see the others.'
						);
					}
				}
				const sheet = await photos.contactSheet(
					found.map((item) => ({ itemId: item.id, name: item.name }))
				);
				const lines = sheet.cells.map((cell) => `${cell.position}. ${cell.name} (${cell.itemId})`);
				const noPhoto = sheet.cells.filter((cell) => !cell.hasPhoto).map((cell) => cell.position);
				if (noPhoto.length > 0) notes.push(`No photo, placeholder cell: ${noPhoto.join(', ')}.`);
				const header = `Contact sheet: ${sheet.cells.length} items, ${sheet.columns} columns x ${sheet.rows} rows, numbered left to right, top to bottom.`;
				return {
					content: [jpeg(sheet.jpeg), text([header, ...lines, ...notes].join('\n'))]
				};
			})
	);

	server.registerTool(
		'create_item',
		{
			title: 'Create item',
			description:
				'Add a new item to the wardrobe. Only category, section and name are required. ' +
				'Use list_sections first to reuse a section name that exists. ' +
				'Returns the new item as JSON. Abby adds photos in the web app. This tool cannot.',
			inputSchema: createItemShape
		},
		(input) =>
			guard('create_item', async () => {
				const item = await items.create(toItemCreate(input));
				return { content: [json(toItemOutput(item))] };
			})
	);

	server.registerTool(
		'update_item',
		{
			title: 'Update item',
			description:
				'Change fields of one item. Give only the fields to change. Fields that are absent do not change. ' +
				'"tags" replaces the full tag list. Returns the changed item as JSON.',
			inputSchema: updateItemShape,
			annotations: { idempotentHint: true }
		},
		({ id, ...fields }) =>
			guard('update_item', async () => {
				const item = await items.update(id, toItemUpdate(fields));
				return { content: [json(toItemOutput(item))] };
			})
	);

	server.registerTool(
		'archive_item',
		{
			title: 'Archive item',
			description:
				'Archive an item that Abby no longer has. The item stays in the database and hides from search unless include_archived is true. ' +
				'There is no delete. Returns the archived item as JSON.',
			inputSchema: archiveItemShape,
			annotations: { idempotentHint: true }
		},
		(input) =>
			guard('archive_item', async () => {
				const item = await items.archive(input.id);
				return { content: [json(toItemOutput(item))] };
			})
	);

	server.registerTool(
		'list_sections',
		{
			title: 'List sections',
			description:
				'List the eight categories with their sections and item counts, the status values, and the tags in use with their counts. ' +
				'Use it to learn the words that the filters of search_items accept. Archived items do not count.',
			inputSchema: listSectionsShape,
			annotations: { readOnlyHint: true }
		},
		() =>
			guard('list_sections', async () => {
				const [categories, tags] = await Promise.all([items.listSections(), items.listTags()]);
				return {
					content: [
						json({
							categories: toSectionsOutput(categories),
							statuses: STATUSES.map((status) => ({ status, label: STATUS_LABELS[status] })),
							tags
						})
					]
				};
			})
	);
}
