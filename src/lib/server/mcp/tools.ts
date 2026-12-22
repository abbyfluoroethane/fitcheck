// The MCP tools.
//
// Rules:
// - A handler calls only `services` (items, locations, photos and profile).
// - A handler does not throw for NotFoundError, ValidationError or InputError. It returns a
//   result with isError: true and the message as text.
// - A location input is an id or a name, ignoring case (findLocation). An unknown one gets an
//   error that lists the location names.
// - search_items and contact_sheet with no location look at the current location of the
//   profile, and say so in the first line. With no wear filter, they leave out dirty items and
//   say how many. With ids, contact_sheet shows every id and names the dirty cells.
// - get_item and contact_sheet return photos as image content (base64 JPEG, mimeType
//   image/jpeg), never as a URL. Claude can look at image content. It cannot open our URLs.
// - Tool outputs use snake_case field names. mappers.ts does all the name mapping.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { findLocation, locationNamesText, type Location } from '../../shared/locations';
import { STATUS_LABELS, STATUSES, type ItemFilters } from '../../shared/types';
import { WEAR_STATES, type Wear } from '../../shared/wear';
import { NotFoundError, ValidationError } from '../errors';
import { CONTACT_SHEET_MAX_ITEMS } from '../photos';
import type { Services } from '../services';
import {
	issuesText,
	locationNames,
	toFilters,
	toLocationOutput,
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
	updateItemShape,
	ALL_LOCATIONS,
	createLocationShape,
	listLocationsShape,
	moveItemsShape,
	renameLocationShape,
	setWearShape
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

/** A bad tool input that the zod check cannot see, such as an unknown location name. */
class InputError extends Error {}

/** The wear states that a search with no wear filter shows: all but dirty. */
const READY_WEAR: Wear[] = WEAR_STATES.filter((wear) => wear !== 'dirty');

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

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
		if (error instanceof InputError) return errorResult(error.message);
		if (error instanceof NotFoundError) {
			const hint = error.kind === 'location' ? 'list_locations' : 'search_items';
			return errorResult(`${error.message}. Use ${hint} to find the right id.`);
		}
		console.error(`MCP tool ${name} failed`, error);
		return errorResult(`The tool ${name} failed on the server. Try again later.`);
	}
}

/** Registers all tools on a server. */
export function registerTools(server: McpServer, services: Services): void {
	const { items, locations, photos, profile } = services;

	/** The names of every location, archived ones too, for the item output. */
	const names = async () => locationNames(await locations.list({ includeArchived: true }));

	/** The location that an id or a name names. Throws InputError with the names when none. */
	const pick = (list: Location[], idOrName: string): Location => {
		const found = findLocation(list, idOrName);
		if (!found) {
			throw new InputError(
				`No location "${idOrName}". The locations are: ${locationNamesText(list)}. ` +
					'Use create_location to make one.'
			);
		}
		return found;
	};

	/** The id of a location input, or undefined when it is absent. */
	const locationId = async (idOrName: string | undefined) =>
		idOrName === undefined ? undefined : pick(await locations.list(), idOrName).id;

	/**
	 * The location and wear filters of search_items and contact_sheet, with the lines that the
	 * result begins with. `hidesDirty` is true when the search leaves out dirty items.
	 */
	const scope = async (input: {
		location?: string | string[];
		wear?: Wear | Wear[];
	}): Promise<{
		filters: Pick<ItemFilters, 'locationId' | 'wear'>;
		notes: string[];
		hidesDirty: boolean;
	}> => {
		const notes: string[] = [];
		const filters: Pick<ItemFilters, 'locationId' | 'wear'> = {};
		const list = await locations.list();
		if (input.location === undefined) {
			const { currentLocationId } = await profile.get();
			const current = list.find((entry) => entry.id === currentLocationId);
			if (current) {
				filters.locationId = [current.id];
				notes.push(
					`Showing items at ${current.name}, the current location. ` +
						`Pass location: "${ALL_LOCATIONS}" to search everywhere.`
				);
			}
		} else {
			const wanted = Array.isArray(input.location) ? input.location : [input.location];
			const all = wanted.some((value) => value.trim().toLowerCase() === ALL_LOCATIONS);
			if (!all) filters.locationId = [...new Set(wanted.map((value) => pick(list, value).id))];
		}
		const hidesDirty = input.wear === undefined;
		filters.wear = input.wear === undefined ? READY_WEAR : [input.wear].flat();
		return { filters, notes, hidesDirty };
	};

	/** The line that says how many dirty items a search left out, or none. */
	const dirtyNote = async (filters: ItemFilters): Promise<string[]> => {
		const dirty = await items.count({ ...filters, wear: ['dirty'] });
		return dirty === 0
			? []
			: [`Left out ${plural(dirty, 'dirty item')}. Pass wear: "dirty" to see them.`];
	};

	server.registerTool(
		'search_items',
		{
			title: 'Search items',
			description:
				'Find clothes in the wardrobe by text, category, section, color, size, tag, status, style field (fit, cut, length and the rest), fit_status, location or wear. ' +
				'With no location, it searches the current location of the profile (the first line says so), or everywhere when none is current. Pass location: "all" to search everywhere. ' +
				'A dirty item is not ready to wear: with no wear filter, dirty items are left out and a line says how many. ' +
				'A style filter takes one value or a list, and matches any of them. ' +
				'fit is the cut of the garment (a store\'s "relaxed fit"). fit_status, shown as "Sizing", is how a variant fits the user now. Use fit_status "wearable" for what the user can wear today, and "outgrown" for what no longer fits. ' +
				'All filters combine with AND. Results come as groups: one base item (name, brand, model, ' +
				'category, section, the style fields that are set) with the variants that match (each variant has its own id, color, size, fit, fit_status, status, location, wear and last_worn_at). ' +
				'Returns compact JSON: no images and no notes. "total_groups" is the count of all matching groups, ' +
				'"returned" is the count of groups in this result. ' +
				'To see what items look like, pass variant ids to contact_sheet (many items) or get_item (one item).',
			inputSchema: searchItemsShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('search_items', async () => {
				const { filters, notes, hidesDirty } = await scope(input);
				const base = { ...toFilters(input), ...filters };
				const groups = await items.searchGroups({ ...base, limit: input.limit });
				const total = await items.countGroups(base);
				if (hidesDirty) notes.push(...(await dirtyNote(base)));
				const known = await names();
				const body = json({
					total_groups: total,
					returned: groups.length,
					groups: groups.map((group) => toGroupRow(group, known))
				});
				return { content: notes.length > 0 ? [text(notes.join('\n')), body] : [body] };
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
				const content: CallToolResult['content'] = [json(toItemOutput(item, await names()))];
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
				`With filters, the sheet shows the first ${CONTACT_SHEET_MAX_ITEMS} matches, with the same defaults as search_items: the current location, and no dirty items. ` +
				'When you give ids, the filters do nothing, and the text names the dirty cells.',
			inputSchema: contactSheetShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('contact_sheet', async () => {
				const notes: string[] = [];
				let lead: string[] = [];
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
					const scoped = await scope(input);
					lead = scoped.notes;
					const base = { ...toFilters(input), ...scoped.filters };
					if (scoped.hidesDirty) lead.push(...(await dirtyNote(base)));
					found = await items.search({ ...base, limit: CONTACT_SHEET_MAX_ITEMS });
					if (found.length === 0) {
						return {
							content: [
								text([...lead, 'No items match these filters. No sheet was made.'].join('\n'))
							]
						};
					}
					const total = await items.count(base);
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
				const dirtyIds = new Set(
					found.filter((item) => item.wear === 'dirty').map((item) => item.id)
				);
				const dirty = sheet.cells
					.filter((cell) => dirtyIds.has(cell.itemId))
					.map((cell) => cell.position);
				if (dirty.length > 0) notes.push(`Dirty, not ready to wear: ${dirty.join(', ')}.`);
				const header = `Contact sheet: ${sheet.cells.length} items, ${sheet.columns} columns x ${sheet.rows} rows, numbered left to right, top to bottom.`;
				return {
					content: [jpeg(sheet.jpeg), text([...lead, header, ...lines, ...notes].join('\n'))]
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
				'location is a location id or name. When absent, the item goes to the default location. wear is clean when absent. ' +
				'Use list_sections first to reuse a section name that exists. ' +
				'Returns the new item as JSON. To add a photo, use add_item_photo_from_url.',
			inputSchema: createItemShape
		},
		(input) =>
			guard('create_item', async () => {
				const home = await locationId(input.location);
				const item = await items.create({
					...toItemCreate(input),
					...(home ? { locationId: home } : {})
				});
				return { content: [json(toItemOutput(item, await names()))] };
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
				'location (an id or a name) and wear are per variant. To move or mark many items, use move_items or set_wear. ' +
				'"tags" replaces the full tag list. Returns the changed item as JSON.',
			inputSchema: updateItemShape,
			annotations: { idempotentHint: true }
		},
		({ id, location, ...fields }) =>
			guard('update_item', async () => {
				const home = await locationId(location);
				const item = await items.update(id, {
					...toItemUpdate(fields),
					...(home ? { locationId: home } : {})
				});
				return { content: [json(toItemOutput(item, await names()))] };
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
				return { content: [json(toItemOutput(item, await names()))] };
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
				'category, section, name, brand, model and style fields. Give only the fields of the variant: color, size, fit, fit_notes, fit_status, status, location, wear and the rest. ' +
				'When location is absent, the variant goes where the base item is. ' +
				'Returns the new variant as JSON.',
			inputSchema: addVariantShape
		},
		({ base_id, location, ...fields }) =>
			guard('add_variant', async () => {
				const home = await locationId(location);
				const item = await items.addVariant(base_id, {
					...toVariantCreate(fields),
					...(home ? { locationId: home } : {})
				});
				return { content: [json(toItemOutput(item, await names()))] };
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
				return { content: [json(toItemOutput(item, await names()))] };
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
				return { content: [json(toItemOutput(item, await names()))] };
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
						...toItemOutput(item, await names()),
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
				'their current size in each size system, and current_location: where they are now, or null for everywhere. A current size is a guideline: it sets the inferred fit_status of the variants in that system. ' +
				'Use it with a brand size chart when shopping. The profile is private to the user.',
			inputSchema: getProfileShape,
			annotations: { readOnlyHint: true }
		},
		() =>
			guard('get_profile', async () => {
				const [current, known] = await Promise.all([profile.get(), names()]);
				return { content: [json(toProfileOutput(current, known))] };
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
				'current_location (a location id or name, or null for everywhere) says where the user is now. ' +
				'Returns the profile as JSON and "refitted": the count of variants whose fit_status changed.',
			inputSchema: updateProfileShape,
			annotations: { idempotentHint: false }
		},
		(input) =>
			guard('update_profile', async () => {
				const here =
					input.current_location === null ? null : await locationId(input.current_location);
				const result = await profile.update(toProfileUpdate(input, here));
				return {
					content: [
						json({
							...toProfileOutput(result.profile, await names()),
							refitted: result.refitted
						})
					]
				};
			})
	);

	server.registerTool(
		'list_locations',
		{
			title: 'List locations',
			description:
				'List the places where the clothes are, such as a closet, a dresser or a second home, in order. ' +
				'Each has its id, name, default (new items go there), current (where the user is now) and item_count (items that are not archived).',
			inputSchema: listLocationsShape,
			annotations: { readOnlyHint: true }
		},
		(input) =>
			guard('list_locations', async () => {
				const [list, { currentLocationId }] = await Promise.all([
					locations.list({ includeArchived: input.include_archived }),
					profile.get()
				]);
				const current = list.find((entry) => entry.id === currentLocationId);
				return {
					content: [
						json({
							current_location: current?.name ?? null,
							locations: list.map((entry) => toLocationOutput(entry, currentLocationId))
						})
					]
				};
			})
	);

	server.registerTool(
		'create_location',
		{
			title: 'Create location',
			description:
				'Make a new location at the end of the list. The name must be new, ignoring case. Returns the location as JSON.',
			inputSchema: createLocationShape
		},
		(input) =>
			guard('create_location', async () => {
				const made = await locations.create(input.name);
				const { currentLocationId } = await profile.get();
				return { content: [json(toLocationOutput(made, currentLocationId))] };
			})
	);

	server.registerTool(
		'rename_location',
		{
			title: 'Rename location',
			description:
				'Give a location a new name. Its items stay in it. Returns the location as JSON.',
			inputSchema: renameLocationShape,
			annotations: { idempotentHint: true }
		},
		(input) =>
			guard('rename_location', async () => {
				const target = pick(await locations.list(), input.location);
				const renamed = await locations.rename(target.id, input.name);
				const { currentLocationId } = await profile.get();
				return { content: [json(toLocationOutput(renamed, currentLocationId))] };
			})
	);

	server.registerTool(
		'move_items',
		{
			title: 'Move items',
			description:
				'Move many items (variant ids) to one location. If one id is unknown, nothing moves. ' +
				'Returns the count of items and the location name.',
			inputSchema: moveItemsShape,
			annotations: { idempotentHint: true }
		},
		(input) =>
			guard('move_items', async () => {
				const target = pick(await locations.list(), input.location);
				const moved = await items.bulkUpdate(input.ids, { locationId: target.id });
				return { content: [json({ moved, location: target.name })] };
			})
	);

	server.registerTool(
		'set_wear',
		{
			title: 'Set wear',
			description:
				'Mark many items (variant ids) clean, worn (can be worn again) or dirty. Worn and dirty set last_worn_at to today. ' +
				'If one id is unknown, nothing changes. Returns the count of items.',
			inputSchema: setWearShape,
			annotations: { idempotentHint: true }
		},
		(input) =>
			guard('set_wear', async () => {
				const updated = await items.bulkUpdate(input.ids, { wear: input.wear });
				return { content: [json({ updated, wear: input.wear })] };
			})
	);
}
