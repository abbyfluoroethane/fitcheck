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
	toGroupRow,
	toItemCreate,
	toItemOutput,
	toItemUpdate,
	toSectionsOutput,
	toSizeSystemsOutput,
	toFitStatusesOutput,
	toProfileOutput,
	toProfileUpdate,
	toVariantCreate,
	variantLabel
} from './mappers';
import {
	addItemPhotoFromUrlShape,
	addVariantShape,
	archiveItemShape,
	joinGroupShape,
	leaveGroupShape,
	contactSheetShape,
	createItemShape,
	getItemShape,
	getProfileShape,
	listSectionsShape,
	updateProfileShape,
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

/** Registers all tools on a server. */
export function registerTools(server: McpServer, services: Services): void {
	const { items, photos, profile } = services;

	server.registerTool(
		'search_items',
		{
			title: 'Search items',
			description:
				'Find clothes in the wardrobe by text, category, section, color, size, tag, status, style field (fit, cut, length and the rest) or fit_status. ' +
				'A style filter takes one value or a list, and matches any of them. ' +
				'fit is the cut of the garment (a store\'s "relaxed fit"). fit_status, shown as "Sizing", is how a variant fits the user now. Use fit_status "wearable" for what the user can wear today, and "outgrown" for what no longer fits. ' +
				'All filters combine with AND. Results come as groups: one base item (name, brand, model, ' +
				'category, section, the style fields that are set) with the variants that match (each variant has its own id, color, size, fit, fit_status and status). ' +
				'Returns compact JSON: no images and no notes. "total_groups" is the count of all matching groups, ' +
				'"returned" is the count of groups in this result. ' +
				'To see what items look like, pass variant ids to contact_sheet (many items) or get_item (one item).',
			inputSchema: searchItemsShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('search_items', async () => {
				const groups = await items.searchGroups(toFilters(input, input.limit));
				const total = await items.countGroups(toFilters(input));
				return {
					content: [
						json({ total_groups: total, returned: groups.length, groups: groups.map(toGroupRow) })
					]
				};
			})
	);

	server.registerTool(
		'get_item',
		{
			title: 'Get item',
			description:
				'Get all fields of one item (including notes, style fields and fit_notes) and its primary photo as an image that you can look at. ' +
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
					found.map((item) => ({ itemId: item.id, name: variantLabel(item) }))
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
				'Add a new base item to the wardrobe. Only category, section and name are required. ' +
				'Keep the name plain: the color goes in color, the brand in brand, the model in model. ' +
				'For another color or size of an item that exists, use add_variant instead. ' +
				'A size is a size_system and a size from its list (see list_sections). A wrong size gets an error that lists the right ones. ' +
				'Style fields (fit, cut, rise, length, silhouette, neckline, sleeve, heel, heel_shape) take a value from their list, as a key or a label. ' +
				'list_sections gives the fields and values of each category. inseam, heel_height and platform_height are inches. ' +
				'Put free notes on the fit and style in fit_notes. ' +
				'Use list_sections first to reuse a section name that exists. ' +
				'Returns the new item as JSON. To add a photo, use add_item_photo_from_url.',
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
				'category, section, name, brand, model and the style fields but fit are shared by all variants of the group: a change to one changes all of them. ' +
				'Style fields take a key or a label. Null clears a field. ' +
				'fit_status (shown as "Sizing") is per variant: how it fits the user now, not the cut. A value set here is manual and always wins over inference. Null goes back to the inferred value. ' +
				'To confirm an inferred fit_status, set the same value. ' +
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
				'Archive an item that the user no longer has. The item stays in the database and hides from search unless include_archived is true. ' +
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
				'List the eight categories with their sections, item counts, size systems (the default first) and style fields with their values, the size systems with their sizes, ' +
				'the status values, the fit_status values, and the tags in use with their counts. ' +
				'A section with its own style_fields (for example Shorts or Skirts) uses those in place of the category ones. ' +
				'Use it to learn the words that the filters of search_items, the size fields and the style fields accept. Archived items do not count.',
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
							size_systems: toSizeSystemsOutput(),
							statuses: STATUSES.map((status) => ({ status, label: STATUS_LABELS[status] })),
							fit_statuses: toFitStatusesOutput(),
							tags
						})
					]
				};
			})
	);

	server.registerTool(
		'add_variant',
		{
			title: 'Add variant',
			description:
				'Add another color or size of an item that exists. The new variant joins the group of base_id and takes its ' +
				'category, section, name, brand, model and style fields. Give only the fields of the variant: color, size, fit, fit_notes, fit_status, status and the rest. ' +
				'Returns the new variant as JSON.',
			inputSchema: addVariantShape
		},
		({ base_id, ...fields }) =>
			guard('add_variant', async () => {
				const item = await items.addVariant(base_id, toVariantCreate(fields));
				return { content: [json(toItemOutput(item))] };
			})
	);

	server.registerTool(
		'join_group',
		{
			title: 'Join group',
			description:
				'Move an item into the group of another item, to nest two items that are the same thing in another color or size. ' +
				'The moved item takes the category, section, name, brand, model and style fields (but fit) of the target. Its color, size, photos, notes ' +
				'and tags stay. Returns the moved item as JSON.',
			inputSchema: joinGroupShape,
			annotations: { idempotentHint: true }
		},
		(input) =>
			guard('join_group', async () => {
				const item = await items.joinGroup(input.id, input.target_id);
				return { content: [json(toItemOutput(item))] };
			})
	);

	server.registerTool(
		'leave_group',
		{
			title: 'Leave group',
			description:
				'Take an item out of its group. It keeps all its fields and becomes a base item of its own. ' +
				'Returns the item as JSON.',
			inputSchema: leaveGroupShape,
			annotations: { idempotentHint: true }
		},
		(input) =>
			guard('leave_group', async () => {
				const item = await items.leaveGroup(input.id);
				return { content: [json(toItemOutput(item))] };
			})
	);

	server.registerTool(
		'add_item_photo_from_url',
		{
			title: 'Add photo from URL',
			description:
				'Download an image from a public web address (for example a product photo from a shop) and add it to an item. ' +
				'The server removes the background when it can. Use a direct image address, not a page address. ' +
				'Returns the item as JSON and the new photo as an image, so you can check it.',
			inputSchema: addItemPhotoFromUrlShape
		},
		(input) =>
			guard('add_item_photo_from_url', async () => {
				const photo = await photos.saveFromUrl(input.id, input.url, {
					makePrimary: input.make_primary,
					removeBackground: input.remove_background
				});
				const item = await items.get(input.id);
				if (!item) throw new NotFoundError('item', input.id);
				const notes: string[] = [];
				if (input.remove_background && photos.canRemoveBackground() && !photo.hasCutout) {
					notes.push('The background removal failed. The photo keeps its background.');
				}
				const content: CallToolResult['content'] = [
					json({
						...toItemOutput(item),
						new_photo_id: photo.id,
						background_removed: photo.hasCutout
					})
				];
				if (notes.length > 0) content.push(text(notes.join(' ')));
				const image = photo.isPrimary ? await photos.readMcpJpeg(item.id) : null;
				if (image) content.push(jpeg(image));
				return { content };
			})
	);

	server.registerTool(
		'get_profile',
		{
			title: 'Get profile',
			description:
				"Get the user's body measurements (the latest of each kind, and the full history with dates), the unit they want lengths in, " +
				'and their current size in each size system. A current size is a guideline: it sets the inferred fit_status of the variants in that system. ' +
				'Use it with a brand size chart when shopping. The profile is private to the user.',
			inputSchema: getProfileShape,
			annotations: { readOnlyHint: true }
		},
		() =>
			guard('get_profile', async () => {
				return { content: [json(toProfileOutput(await profile.get()))] };
			})
	);

	server.registerTool(
		'update_profile',
		{
			title: 'Update profile',
			description:
				'Change the profile: add measurements (height, bust, underbust, waist, hip, inseam; old ones stay as history), remove a wrong one by id, ' +
				'set the length unit, or set the current size of a size system (null clears it). The bra size is the current size of the bra system. ' +
				'A new current size infers the fit_status of every variant in that system again, except a fit_status set by hand. ' +
				'Returns the profile as JSON and "refitted": the count of variants whose fit_status changed.',
			inputSchema: updateProfileShape,
			annotations: { idempotentHint: false }
		},
		(input) =>
			guard('update_profile', async () => {
				const result = await profile.update(toProfileUpdate(input));
				return {
					content: [json({ ...toProfileOutput(result.profile), refitted: result.refitted })]
				};
			})
	);
}
