// Shared contracts. The web UI, the item service, the photo service and the MCP tools all use
// these types. This file has no server-only imports, so client code can import it.
//
// Field names are camelCase in TypeScript. The MCP tools use snake_case names for their inputs
// and outputs (see src/lib/server/mcp/schemas.ts).

import { z } from 'zod';
import { ALL_COLORS, COLORS } from './colors';
import {
	OTHER_SIZE_MAX,
	SIZE_SYSTEMS,
	SIZE_WIDTHS,
	type SizeSystem,
	type SizeWidth
} from './sizes';
import {
	FIT_NOTES_MAX,
	LIST_FIELDS,
	NUMBER_FIELDS,
	type ListField,
	type NumberField
} from './styles';
import { MAX_QUANTITY, UNITS, type Unit } from './units';
import {
	FIT_STATUS_FILTER_MESSAGE,
	FIT_STATUSES,
	findFitStatus,
	readFitStatusFilter,
	type FitSource,
	type FitStatus
} from './fit-status';
import { findWear, WEAR_STATES, type Wear } from './wear';
import { locationIdSchema } from './locations';

export const CATEGORIES = [
	'tops',
	'bottoms',
	'dresses_skirts',
	'outerwear',
	'shoes',
	'underwear',
	'sleep_lounge',
	'accessories'
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
	tops: 'Tops',
	bottoms: 'Bottoms',
	dresses_skirts: 'Dresses and skirts',
	outerwear: 'Outerwear',
	shoes: 'Shoes',
	underwear: 'Underwear',
	sleep_lounge: 'Sleep and lounge',
	accessories: 'Accessories'
};

export const STATUSES = ['love', 'ok', 'rarely', 'donate'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
	love: 'Love',
	ok: 'OK',
	rarely: 'Rarely worn',
	donate: 'Donate'
};

export const DEFAULT_STATUS: Status = 'ok';

export const PHOTO_VARIANTS = ['original', 'thumb', 'mcp', 'sm', 'md', 'lg'] as const;
/**
 * - original: the uploaded file, unchanged.
 * - thumb: JPEG of the studio image, longest side 400 px, on the light tile color.
 * - mcp: JPEG of the studio image, longest side 1024 px, on the light tile color. For Claude.
 * - sm, md, lg: WebP of the studio image with its transparency, longest side 480, 960 and
 *   2133 px. For the web UI, on the tile color of the theme.
 */
export type PhotoVariant = (typeof PHOTO_VARIANTS)[number];

/** A photo as the UI and the MCP tools see it. File paths stay on the server. */
export interface Photo {
	id: string;
	itemId: string;
	isPrimary: boolean;
	/** True when the background was removed. The thumb and mcp copies then show the cutout. */
	hasCutout: boolean;
	/** ISO 8601 UTC datetime. */
	createdAt: string;
}

/** One piece of clothing. Every service call that returns an item returns this shape. */
export interface Item {
	/** ULID. */
	id: string;
	/**
	 * The variant group. Items with the same groupId are variants of one base item. They share
	 * GROUP_FIELDS and SHARED_STYLE_FIELDS, and have their own color, size, fit, status, photos and
	 * the rest. An item that
	 * is alone has its own id here.
	 */
	groupId: string;
	category: Category;
	/** Free text. The default sections are in src/lib/shared/sections.ts. */
	section: string;
	name: string;
	brand: string | null;
	/** The model or product line, for example "724" or "Polley". */
	model: string | null;
	/** Main color: a key of COLORS (src/lib/shared/colors.ts). Empty string when not set yet. */
	color: string;
	/** A key of COLORS, or null. */
	colorSecondary: string | null;
	/** The size system (src/lib/shared/sizes.ts). Null when the item has no size. */
	sizeSystem: SizeSystem | null;
	/**
	 * The size, in the spelling of the system's list (normalizeSize). Null for no size and for
	 * one_size. Show it with formatSize.
	 */
	size: string | null;
	/** Shoes only. Null is a regular width. */
	sizeWidth: SizeWidth | null;
	/**
	 * Style fields (src/lib/shared/styles.ts). A list field holds a key of its list, such as
	 * `wide_leg`. A number field holds inches. Null: not set. Fit is per variant. The rest are
	 * shared by the group (SHARED_STYLE_FIELDS).
	 */
	fit: string | null;
	/** Free notes on the fit and the style, for what the lists do not cover. */
	fitNotes: string | null;
	cut: string | null;
	rise: string | null;
	length: string | null;
	inseam: number | null;
	silhouette: string | null;
	neckline: string | null;
	sleeve: string | null;
	heel: string | null;
	heelShape: string | null;
	heelHeight: number | null;
	platformHeight: number | null;
	/**
	 * How the variant fits the user now (src/lib/shared/fit-status.ts). Null: unknown. Per
	 * variant. Not `fit`, which is the cut of the garment.
	 */
	fitStatus: FitStatus | null;
	/** inferred: from the size and the current size. manual: set by the user. Null when unknown. */
	fitStatusSource: FitSource | null;
	/**
	 * The location of the variant (src/lib/shared/locations.ts). Per variant, not shared by the
	 * group. Always set: an item is always in one location of its owner.
	 */
	locationId: string;
	/** Clean or dirty (src/lib/shared/wear.ts). Per variant. */
	wear: Wear;
	/** Date as YYYY-MM-DD: the day the variant was last marked dirty. Null: never. */
	lastWornAt: string | null;
	/** How many of the item: 1 or more. */
	quantity: number;
	/** The unit of the quantity (src/lib/shared/units.ts). */
	unit: Unit;
	status: Status;
	/** Empty string when there are no notes. */
	notes: string;
	/** Date as YYYY-MM-DD. */
	acquiredOn: string | null;
	/** ISO 8601 UTC datetime. Null when the item is not archived. */
	archivedAt: string | null;
	/** ISO 8601 UTC datetime. */
	createdAt: string;
	/** ISO 8601 UTC datetime. */
	updatedAt: string;
	/** Tag names, lowercase, sorted A to Z. */
	tags: string[];
	/** Id of the primary photo. Null when the item has no photo. */
	primaryPhotoId: string | null;
}

/** An item with all of its photos. The primary photo is first, then oldest first. */
export interface ItemDetail extends Item {
	photos: Photo[];
	/**
	 * The other variants in the group of the item, archived ones too, in group order (see
	 * ItemGroup). Empty when the item is alone.
	 */
	variants: Item[];
}

/**
 * The fields that all variants of a group share. A change to one changes all of them. The style
 * fields in SHARED_STYLE_FIELDS (src/lib/shared/styles.ts) are shared the same way.
 */
export const GROUP_FIELDS = ['category', 'section', 'name', 'brand', 'model'] as const;
export type GroupField = (typeof GROUP_FIELDS)[number];

/** A base item and the variants that matched a search. */
export interface ItemGroup {
	groupId: string;
	category: Category;
	section: string;
	name: string;
	brand: string | null;
	model: string | null;
	/** The matching variants: color A to Z, then size, then id. At least one. */
	variants: Item[];
}

/** The count of items in one section. Archived items do not count. */
export interface SectionCount {
	section: string;
	count: number;
	/** True when the section is one of the default sections of its category. */
	isDefault: boolean;
}

export interface CategorySections {
	category: Category;
	label: string;
	/** Count of items in the category. Archived items do not count. */
	count: number;
	/** Default sections first, in their fixed order. Then other sections, A to Z. */
	sections: SectionCount[];
}

/** The different brands in use, A to Z. For the combobox hints of the forms. */
export interface FieldValues {
	brands: string[];
}

export interface TagCount {
	name: string;
	/** Count of items with the tag. Archived items do not count. */
	count: number;
}

// ---- zod schemas ----

const trimmed = z.string().trim();
/** Optional text. An empty or blank string becomes null. */
const optionalText = (max: number) =>
	z
		.union([trimmed.max(max), z.null()])
		.optional()
		.transform((value) => (value === undefined ? undefined : value === '' ? null : value));

const isoDate = z
	.string()
	.trim()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
	.refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Not a real date');

export const categorySchema = z.enum(CATEGORIES);

const COLOR_MESSAGE = `Choose one of: ${COLORS.join(', ')}, or a denim wash: ${ALL_COLORS.filter((c) => !(COLORS as readonly string[]).includes(c)).join(', ')}`;
/** A palette color. Case is ignored. */
export const colorSchema = trimmed.toLowerCase().pipe(z.enum(ALL_COLORS, { error: COLOR_MESSAGE }));

export const unitSchema = z.enum(UNITS, { error: `Choose one of: ${UNITS.join(', ')}` });
export const quantitySchema = z
	.number({ error: 'Enter a whole number' })
	.int('Enter a whole number')
	.min(1, 'At least 1')
	.max(MAX_QUANTITY, `At most ${MAX_QUANTITY}`);
/** A palette color, or '' for not set. */
const mainColor = z.union([z.literal(''), colorSchema], { error: COLOR_MESSAGE });
/** A palette color, or null. '' becomes null. Absent stays absent. */
const secondColor = z
	.union([z.literal(''), z.null(), colorSchema], { error: COLOR_MESSAGE })
	.optional()
	.transform((value) => (value === undefined ? undefined : value === '' ? null : value));
export const statusSchema = z.enum(STATUSES);

/** An enum value, or null. '' becomes null. Absent stays absent. */
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
	z
		.union([z.literal(''), z.null(), z.enum(values, { error: message })], { error: message })
		.optional()
		.transform((value) => (value === undefined ? undefined : value === '' ? null : value));
export const sizeSystemSchema = optionalEnum(
	SIZE_SYSTEMS,
	`Choose one of: ${SIZE_SYSTEMS.join(', ')}`
);
export const sizeWidthSchema = optionalEnum(
	SIZE_WIDTHS,
	`Choose one of: ${SIZE_WIDTHS.join(', ')}, or none for a regular width`
);

/**
 * The style fields of a write. A list field takes a key, a label or a near spelling. A number
 * field takes inches as a number or text. The service checks them with normalizeStyle
 * (src/lib/shared/styles.ts). '' and null clear a field. Absent stays absent.
 */
const styleListInput = z.union([trimmed.max(60), z.null()]).optional();
const styleNumberInput = z.union([z.number(), trimmed.max(20), z.null()]).optional();
const styleInputShape = {
	...(Object.fromEntries(LIST_FIELDS.map((field) => [field, styleListInput])) as Record<
		ListField,
		typeof styleListInput
	>),
	...(Object.fromEntries(NUMBER_FIELDS.map((field) => [field, styleNumberInput])) as Record<
		NumberField,
		typeof styleNumberInput
	>),
	fitNotes: optionalText(FIT_NOTES_MAX)
};

/** A style filter: one value or a list. Each value is a key or a label. */
const styleFilter = z
	.union([trimmed.max(60), z.array(trimmed.max(60)).max(30)])
	.optional()
	.transform((value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]));
const styleFilterShape = Object.fromEntries(
	LIST_FIELDS.map((field) => [field, styleFilter])
) as Record<ListField, typeof styleFilter>;

const FIT_STATUS_MESSAGE = `Choose one of: ${FIT_STATUSES.join(', ')}, or null to infer it from the size`;

/**
 * A fit status of a write. A value or a label sets it by hand. Null and '' clear the value set by
 * hand, so the status comes from the size again. Absent stays absent.
 */
export const fitStatusSchema = z
	.union([z.null(), z.string().trim().max(20)])
	.optional()
	.transform((value, ctx): FitStatus | null | undefined => {
		if (value === undefined) return undefined;
		if (value === null || value === '') return null;
		const found = findFitStatus(value);
		if (!found) {
			ctx.addIssue({ code: 'custom', message: FIT_STATUS_MESSAGE });
			return z.NEVER;
		}
		return found;
	});

/**
 * A fit status filter: one word or a list. Each is a value, a label, or a shortcut: wearable
 * (snug, fits, loose), outgrown (too small, too big) or unknown (no fit status).
 */
const fitStatusFilter = z
	.union([trimmed.max(20), z.array(trimmed.max(20)).max(10)])
	.optional()
	.transform((value, ctx) => {
		if (value === undefined) return undefined;
		const match = readFitStatusFilter(Array.isArray(value) ? value : [value]);
		if (!match) {
			ctx.addIssue({ code: 'custom', message: FIT_STATUS_FILTER_MESSAGE });
			return z.NEVER;
		}
		return match;
	});

const WEAR_MESSAGE = `Choose one of: ${WEAR_STATES.join(', ')}`;
/** A wear state. Case is ignored. "worn" is another word for dirty (findWear). */
export const wearSchema = z.string().transform((value, ctx): Wear => {
	const wear = findWear(value);
	if (!wear) {
		ctx.addIssue({ code: 'custom', message: WEAR_MESSAGE });
		return z.NEVER;
	}
	return wear;
});

/** A tag name: trimmed, lowercase, 1 to 40 characters. */
export const tagNameSchema = trimmed.toLowerCase().min(1).max(40);

/** Input for ItemService.create. */
export const itemCreateSchema = z.object({
	category: categorySchema,
	section: trimmed.min(1).max(80),
	name: trimmed
		.min(1, 'Enter a name for this item.')
		.max(200, 'Keep the name under 200 characters'),
	brand: optionalText(120),
	model: optionalText(120),
	color: mainColor.default(''),
	colorSecondary: secondColor,
	/** The size fields go through resolveSize (src/lib/shared/sizes.ts) in the service. */
	sizeSystem: sizeSystemSchema,
	size: optionalText(OTHER_SIZE_MAX),
	sizeWidth: sizeWidthSchema,
	...styleInputShape,
	fitStatus: fitStatusSchema,
	quantity: quantitySchema.default(1),
	/** When absent, the service picks one from the category and section (defaultUnit). */
	unit: unitSchema.optional(),
	status: statusSchema.default(DEFAULT_STATUS),
	notes: trimmed.max(4000).default(''),
	acquiredOn: z
		.union([isoDate, z.literal(''), z.null()])
		.optional()
		.transform((value) => (value === undefined ? undefined : value === '' ? null : value)),
	/** Replaces the full tag list. The service drops duplicates. */
	tags: z.array(tagNameSchema).max(30).default([]),
	/**
	 * The location id. It must be a location of the owner that is not archived. When absent, the
	 * service uses the default location (create) or the location of the base item (addVariant).
	 */
	locationId: locationIdSchema.optional(),
	/** When absent: clean. Dirty sets lastWornAt to today. */
	wear: wearSchema.optional()
});
/** What a caller passes to ItemService.create. */
export type ItemCreate = z.input<typeof itemCreateSchema>;
/** What the service works with after it parses an ItemCreate. */
export type ItemCreateParsed = z.output<typeof itemCreateSchema>;

/**
 * Input for ItemService.update. Every field is optional. A field that is absent does not change.
 * `tags`, when present, replaces the full tag list.
 */
export const itemUpdateSchema = z.object({
	category: categorySchema.optional(),
	section: trimmed.min(1).max(80).optional(),
	name: trimmed
		.min(1, 'Enter a name for this item.')
		.max(200, 'Keep the name under 200 characters')
		.optional(),
	brand: optionalText(120),
	model: optionalText(120),
	color: mainColor.optional(),
	colorSecondary: secondColor,
	sizeSystem: sizeSystemSchema,
	size: optionalText(OTHER_SIZE_MAX),
	sizeWidth: sizeWidthSchema,
	...styleInputShape,
	fitStatus: fitStatusSchema,
	quantity: quantitySchema.optional(),
	unit: unitSchema.optional(),
	status: statusSchema.optional(),
	notes: trimmed.max(4000).optional(),
	acquiredOn: z
		.union([isoDate, z.literal(''), z.null()])
		.optional()
		.transform((value) => (value === undefined ? undefined : value === '' ? null : value)),
	tags: z.array(tagNameSchema).max(30).optional(),
	/** Moves the variant. It must be a location of the owner that is not archived. */
	locationId: locationIdSchema.optional(),
	/** Dirty sets lastWornAt to today. Clean keeps the date. */
	wear: wearSchema.optional()
});
export type ItemUpdate = z.input<typeof itemUpdateSchema>;
export type ItemUpdateParsed = z.output<typeof itemUpdateSchema>;

/**
 * Input for ItemService.addVariant: the fields of a variant. The group fields (GROUP_FIELDS)
 * come from the base item.
 */
export const variantCreateSchema = itemCreateSchema.omit({
	category: true,
	section: true,
	name: true,
	brand: true,
	model: true,
	cut: true,
	rise: true,
	length: true,
	inseam: true,
	silhouette: true,
	neckline: true,
	sleeve: true,
	heel: true,
	heelShape: true,
	heelHeight: true,
	platformHeight: true
});
export type VariantCreate = z.input<typeof variantCreateSchema>;

export const DEFAULT_SEARCH_LIMIT = 50;
export const MAX_SEARCH_LIMIT = 500;

/**
 * Filters for ItemService.search. All filters combine with AND. Text matches ignore case.
 *
 * - text: matches a part of name, brand, model, section, color, colorSecondary, size, fit notes,
 *   notes or a tag name.
 * - fit, cut, rise, …: a style list field. One value or a list, each a key or a label. An item
 *   matches when its value is one of them.
 * - fitStatus: one value or a list, with the shortcuts wearable, outgrown and unknown.
 * - section: exact match, ignore case.
 * - color: a palette color. Matches color or colorSecondary.
 * - tag: exact tag name.
 * - locationId: one location id or a list. An item matches when it is in one of them. Absent:
 *   every location. The location name is not searched by `text`.
 * - wear: clean or dirty, or a list. An item matches when its state is one of them.
 * - includeArchived: when false (the default), archived items do not show.
 */
export const itemFiltersSchema = z.object({
	text: trimmed.max(200).optional(),
	category: categorySchema.optional(),
	section: trimmed.max(80).optional(),
	color: trimmed.max(60).optional(),
	/** A size system. With `size`, the size is read in this system. */
	sizeSystem: z.enum(SIZE_SYSTEMS).optional(),
	/**
	 * A size, ignore case. With no sizeSystem it matches the size in every system that can read it
	 * (sizeFilterValues), so "XL" finds Unisex XL and Women's XL.
	 */
	size: trimmed.max(OTHER_SIZE_MAX).optional(),
	tag: tagNameSchema.optional(),
	status: statusSchema.optional(),
	...styleFilterShape,
	/** How the variant fits now. See fitStatusFilter. */
	fitStatus: fitStatusFilter,
	/** One location id or a list. Always a list after parsing. */
	locationId: z
		.union([locationIdSchema, z.array(locationIdSchema).max(100)])
		.optional()
		.transform((value) =>
			value === undefined ? undefined : Array.isArray(value) ? value : [value]
		),
	/** One wear state or a list. Always a list after parsing, each state once. */
	wear: z
		.union([wearSchema, z.array(wearSchema).max(10)])
		.optional()
		.transform((value) =>
			value === undefined ? undefined : Array.isArray(value) ? [...new Set(value)] : [value]
		),
	includeArchived: z.boolean().default(false),
	limit: z.number().int().min(1).max(MAX_SEARCH_LIMIT).default(DEFAULT_SEARCH_LIMIT),
	offset: z.number().int().min(0).default(0)
});
export type ItemFilters = z.input<typeof itemFiltersSchema>;
export type ItemFiltersParsed = z.output<typeof itemFiltersSchema>;

/**
 * Input for ItemService.bulkUpdate: the fields to set on every item. At least one. The location
 * must be a location of the owner that is not archived.
 */
export const bulkUpdateSchema = z
	.object({
		locationId: locationIdSchema.optional(),
		wear: wearSchema.optional()
	})
	.refine((value) => value.locationId !== undefined || value.wear !== undefined, {
		message: 'Give a location or a wear state.'
	});
export type BulkUpdate = z.input<typeof bulkUpdateSchema>;

/** The most ids that one bulkUpdate takes. */
export const MAX_BULK_IDS = 1000;

/** URL of a photo file for the web UI. The route is src/routes/photos/[id]/[variant]/+server.ts. */
export function photoUrl(photoId: string, variant: PhotoVariant = 'thumb'): string {
	return `/photos/${photoId}/${variant}`;
}

/** The srcset of the studio image of a photo for an `<img>`: sm, md and, with `large`, lg. */
export function photoSrcset(photoId: string, large = false): string {
	const sizes: [PhotoVariant, number][] = [
		['sm', 360],
		['md', 720]
	];
	if (large) sizes.push(['lg', 1600]);
	return sizes.map(([variant, width]) => `${photoUrl(photoId, variant)} ${width}w`).join(', ');
}
