// The MCP tool contract: tool names and input shapes. MCP field names are snake_case.
// Work package C implements the handlers in tools.ts. The names and inputs here are frozen.

import { z } from 'zod';
import { ALL_COLORS } from '../../shared/colors';
import { SIZE_SYSTEMS, SIZE_WIDTHS } from '../../shared/sizes';
import {
	FIT_NOTES_MAX,
	FITS,
	HEEL_SHAPES,
	HEELS,
	NUMBER_RANGES,
	RISES,
	SLEEVES,
	type NumberField
} from '../../shared/styles';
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
	'list_sections',
	'add_variant',
	'join_group',
	'leave_group',
	'add_item_photo_from_url'
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const category = z.enum(CATEGORIES).describe('Category of the item');
const status = z.enum(STATUSES).describe('How much the user likes or wears the item');
const id = z.string().min(1).describe('Item id (ULID)');
const color = z.enum(ALL_COLORS);

const keys = (list: { value: string }[]) => list.map((option) => option.value).join(', ');

/** A style list field: a key or a label, or null to clear it. */
const styleList = (what: string) =>
	z.string().nullable().optional().describe(`${what}. A key or a label. Null clears it`);

/** A style number field in inches, or null to clear it. */
const styleNumber = (what: string, field: NumberField) => {
	const range = NUMBER_RANGES[field];
	return z
		.number()
		.nullable()
		.optional()
		.describe(`${what}, in inches from ${range.min} to ${range.max}. Null clears it`);
};

/** A style filter: one key or label, or a list of them. */
const styleFilter = (what: string) =>
	z
		.union([z.string(), z.array(z.string()).max(30)])
		.optional()
		.describe(`${what}: one key or label, or a list. Matches any of them`);

/** Filters that search_items and contact_sheet share. */
export const filterShape = {
	text: z
		.string()
		.optional()
		.describe(
			'Words to find in name, brand, model, section, color, size, fit notes, notes or tags'
		),
	category: category.optional(),
	section: z.string().optional().describe('Section name, for example "Leggings"'),
	color: color.optional().describe('Matches the main or the secondary color'),
	size_system: z
		.enum(SIZE_SYSTEMS)
		.optional()
		.describe('Only sizes of this size system. list_sections lists the systems'),
	size: z
		.string()
		.optional()
		.describe(
			'A size, for example "XL" or "22W". With no size_system it matches that size in every system'
		),
	tag: z.string().optional().describe('Exact tag name'),
	status: status.optional(),
	fit: styleFilter('Fit, the cut of the garment'),
	cut: styleFilter('Leg cut'),
	rise: styleFilter('Rise'),
	length: styleFilter('Length'),
	silhouette: styleFilter('Silhouette'),
	neckline: styleFilter('Neckline'),
	sleeve: styleFilter('Sleeve length'),
	heel: styleFilter('Heel class'),
	heel_shape: styleFilter('Heel shape'),
	include_archived: z.boolean().default(false).describe('Also show archived items')
};

export const searchItemsShape = {
	...filterShape,
	limit: z.number().int().min(1).max(MAX_SEARCH_LIMIT).default(50).describe('Most groups to return')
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

/** The fields that a variant has for itself. */
const variantFields = {
	color: z
		.union([color, z.literal('')])
		.optional()
		.describe(
			'Main color, from the palette. Use multicolor for prints and a denim_ wash for denim. Empty string clears it'
		),
	color_secondary: color.nullable().optional().describe('Second color, from the palette, or null'),
	size_system: z
		.enum(SIZE_SYSTEMS)
		.nullable()
		.optional()
		.describe(
			'The size system. list_sections gives the systems of each category with their sizes. Null clears the size'
		),
	size: z
		.string()
		.nullable()
		.optional()
		.describe(
			'A size of the size_system, for example "2XL", "22", "22W", "13.5", "38DD" or "32x30". ' +
				'Free text for the system "other". Not needed for "one_size". ' +
				'With no size_system, the server reads the text and picks a system'
		),
	size_width: z
		.enum(SIZE_WIDTHS)
		.nullable()
		.optional()
		.describe('Shoes only. Null is a regular width'),
	fit: z
		.string()
		.nullable()
		.optional()
		.describe(
			`The cut, how the garment is made to sit on a body: ${keys(FITS)}. "tight" still reads as fitted. Null clears it. Free text goes in fit_notes`
		),
	fit_notes: z
		.string()
		.nullable()
		.optional()
		.describe(
			`Free notes on the fit and the style that the lists do not cover, up to ${FIT_NOTES_MAX} characters`
		),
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

/** The fields that all variants of a group share, with every style field but fit. */
const groupFields = {
	section: z.string().describe('Section name. Use list_sections to see the sections in use'),
	name: z
		.string()
		.describe('A short plain name with no color and no brand, for example "Mock neck sweater"'),
	brand: z.string().nullable().optional(),
	model: z
		.string()
		.nullable()
		.optional()
		.describe('Model or product line, for example "724" or "Polley"'),
	cut: styleList('Leg cut of pants, for example "wide_leg"'),
	rise: styleList(`Rise: ${keys(RISES)}`),
	length: styleList('Length. The list depends on the category and section'),
	inseam: styleNumber('Inseam of shorts', 'inseam'),
	silhouette: styleList('Silhouette of a dress, skirt or top, for example "a_line"'),
	neckline: styleList('Neckline, for example "v_neck"'),
	sleeve: styleList(`Sleeve length: ${keys(SLEEVES)}`),
	heel: styleList(`Heel class: ${keys(HEELS)}. When absent, heel_height sets it`),
	heel_shape: styleList(`Heel shape: ${keys(HEEL_SHAPES)}`),
	heel_height: styleNumber('Heel height', 'heelHeight'),
	platform_height: styleNumber('Platform height', 'platformHeight')
};

const itemFields = { ...groupFields, ...variantFields };

export const createItemShape = { category, ...itemFields };

export const updateItemShape = {
	id,
	category: category.optional(),
	...itemFields,
	section: itemFields.section.optional(),
	name: itemFields.name.optional()
};

export const archiveItemShape = { id };

export const addVariantShape = {
	base_id: id.describe('Id of any item in the group. The new variant joins its group'),
	...variantFields
};

export const joinGroupShape = {
	id: id.describe('The item to move'),
	target_id: id.describe('Any item of the group to join')
};

export const leaveGroupShape = { id };

export const addItemPhotoFromUrlShape = {
	id,
	url: z.string().url().describe('A public http or https address of an image'),
	make_primary: z
		.boolean()
		.default(false)
		.describe('Make it the primary photo. The first photo of an item is always primary'),
	remove_background: z
		.boolean()
		.default(true)
		.describe('Remove the background when the server can. Product photos often need it')
};

export const listSectionsShape = {};
