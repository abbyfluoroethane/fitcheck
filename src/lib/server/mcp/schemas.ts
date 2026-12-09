// The MCP tool contract: tool names and input shapes. MCP field names are snake_case.
// Work package C implements the handlers in tools.ts. The names and inputs here are frozen.

import { z } from 'zod';
import { ALL_COLORS } from '../../shared/colors';
import { MAX_QUANTITY, UNITS } from '../../shared/units';
import { CATEGORIES, MAX_SEARCH_LIMIT, STATUSES } from '../../shared/types';
import { CONTACT_SHEET_MAX_ITEMS } from '../photos';

export const TOOL_NAMES = [
	'search_items',
	'get_item',
	'contact_sheet',
	'create_item',
	'update_item',
	'archive_item',
	'list_sections'
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const category = z.enum(CATEGORIES).describe('Category of the item');
const status = z.enum(STATUSES).describe('How much Abby likes or wears the item');
const id = z.string().min(1).describe('Item id (ULID)');
const color = z.enum(ALL_COLORS);

/** Filters that search_items and contact_sheet share. */
export const filterShape = {
	text: z
		.string()
		.optional()
		.describe('Words to find in name, brand, section, color, fit, notes or tags'),
	category: category.optional(),
	section: z.string().optional().describe('Section name, for example "Leggings"'),
	color: color.optional().describe('Matches the main or the secondary color'),
	tag: z.string().optional().describe('Exact tag name'),
	status: status.optional(),
	include_archived: z.boolean().default(false).describe('Also show archived items')
};

export const searchItemsShape = {
	...filterShape,
	limit: z.number().int().min(1).max(MAX_SEARCH_LIMIT).default(50)
};

export const getItemShape = { id };

export const contactSheetShape = {
	ids: z
		.array(id)
		.min(1)
		.max(CONTACT_SHEET_MAX_ITEMS)
		.optional()
		.describe(
			`Item ids to show, up to ${CONTACT_SHEET_MAX_ITEMS}. When absent, the filters pick the items.`
		),
	...filterShape
};

const itemFields = {
	section: z.string().describe('Section name. Use list_sections to see the sections in use'),
	name: z.string(),
	brand: z.string().nullable().optional(),
	color: z
		.union([color, z.literal('')])
		.optional()
		.describe(
			'Main color, from the palette. Use multicolor for prints and a denim_ wash for denim. Empty string clears it'
		),
	color_secondary: color.nullable().optional().describe('Second color, from the palette, or null'),
	size: z.string().nullable().optional(),
	fit: z.string().nullable().optional().describe('How the item fits, free text'),
	quantity: z
		.number()
		.int()
		.min(1)
		.max(MAX_QUANTITY)
		.optional()
		.describe('How many of the item, in its unit. Default 1'),
	unit: z
		.enum(UNITS)
		.optional()
		.describe(
			'Unit of the quantity. When absent on create: pair for shoes, socks and tights, else each'
		),
	status: status.optional(),
	notes: z.string().optional(),
	acquired_on: z.string().nullable().optional().describe('Date as YYYY-MM-DD'),
	tags: z.array(z.string()).optional().describe('Replaces the full tag list')
};

export const createItemShape = { category, ...itemFields };

export const updateItemShape = {
	id,
	category: category.optional(),
	...itemFields,
	section: itemFields.section.optional(),
	name: itemFields.name.optional()
};

export const archiveItemShape = { id };

export const listSectionsShape = {};
