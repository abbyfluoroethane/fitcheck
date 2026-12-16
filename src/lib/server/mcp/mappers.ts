// The one place that maps between MCP names (snake_case) and service names (camelCase).
// Tool inputs go through toItemCreate, toItemUpdate and toFilters. Items go out through
// toItemOutput and toSearchRow.

import type {
	CategorySections,
	Item,
	ItemCreate,
	ItemDetail,
	ItemFilters,
	ItemGroup,
	ItemUpdate,
	VariantCreate
} from '../../shared/types';
import {
	SIZE_SYSTEM_LABELS,
	formatSize,
	sizeSystemsFor,
	sizeValues,
	type SizeSystem,
	type SizeWidth
} from '../../shared/sizes';
import type { ValidationIssue } from '../errors';

/** Changes one camelCase name to snake_case. `colorSecondary` becomes `color_secondary`. */
export function toSnake(name: string): string {
	return name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** Changes a dot path of service field names to MCP field names. `tags.0` stays `tags.0`. */
export function issuePathToSnake(path: string): string {
	return path.split('.').map(toSnake).join('.');
}

/** Makes the text of a ValidationError with MCP field names. */
export function issuesText(issues: readonly ValidationIssue[]): string {
	return issues
		.map((issue) => (issue.path ? `${issuePathToSnake(issue.path)}: ` : '') + issue.message)
		.join('. ');
}

/** The item fields of create_item and update_item, as the MCP tools take them. */
export interface ItemFieldsInput {
	category?: ItemCreate['category'];
	section?: string;
	name?: string;
	brand?: string | null;
	model?: string | null;
	color?: string;
	color_secondary?: string | null;
	size_system?: SizeSystem | null;
	size?: string | null;
	size_width?: SizeWidth | null;
	fit?: string | null;
	quantity?: number;
	unit?: ItemCreate['unit'];
	status?: ItemCreate['status'];
	notes?: string;
	acquired_on?: string | null;
	tags?: string[];
}

/** Maps the snake_case item fields to the camelCase service fields. Drops absent fields. */
function toItemFields(input: ItemFieldsInput): ItemUpdate {
	const fields: ItemUpdate = {
		category: input.category,
		section: input.section,
		name: input.name,
		brand: input.brand,
		model: input.model,
		color: input.color,
		colorSecondary: input.color_secondary,
		sizeSystem: input.size_system,
		size: input.size,
		sizeWidth: input.size_width,
		fit: input.fit,
		quantity: input.quantity,
		unit: input.unit,
		status: input.status,
		notes: input.notes,
		acquiredOn: input.acquired_on,
		tags: input.tags
	};
	for (const key of Object.keys(fields) as (keyof ItemUpdate)[]) {
		if (fields[key] === undefined) delete fields[key];
	}
	return fields;
}

export function toItemCreate(
	input: ItemFieldsInput & Pick<ItemCreate, 'category' | 'section' | 'name'>
): ItemCreate {
	return {
		...toItemFields(input),
		category: input.category,
		section: input.section,
		name: input.name
	};
}

export function toItemUpdate(input: ItemFieldsInput): ItemUpdate {
	return toItemFields(input);
}

/** The fields of add_variant. The group fields are dropped: they come from the base item. */
export function toVariantCreate(input: ItemFieldsInput): VariantCreate {
	const { category, section, name, brand, model, ...rest } = toItemFields(input);
	void category;
	void section;
	void name;
	void brand;
	void model;
	return rest;
}

/** The filters that search_items and contact_sheet take. */
export interface FiltersInput {
	text?: string;
	category?: ItemFilters['category'];
	section?: string;
	color?: string;
	size_system?: SizeSystem;
	size?: string;
	tag?: string;
	status?: ItemFilters['status'];
	include_archived?: boolean;
}

export function toFilters(input: FiltersInput, limit?: number): ItemFilters {
	const filters: ItemFilters = {
		text: input.text,
		category: input.category,
		section: input.section,
		color: input.color,
		sizeSystem: input.size_system,
		size: input.size,
		tag: input.tag,
		status: input.status,
		includeArchived: input.include_archived ?? false,
		limit
	};
	for (const key of Object.keys(filters) as (keyof ItemFilters)[]) {
		if (filters[key] === undefined) delete filters[key];
	}
	return filters;
}

/** One variant inside a group of search_items: only the fields that differ in a group. */
export function toVariantRow(item: Item): Record<string, unknown> {
	return {
		id: item.id,
		color: item.color,
		color_secondary: item.colorSecondary,
		...sizeOutput(item),
		quantity: item.quantity,
		unit: item.unit,
		status: item.status,
		tags: item.tags,
		has_photo: item.primaryPhotoId !== null,
		...(item.archivedAt ? { archived: true } : {})
	};
}

/** The size fields of an item for the MCP output, with the long label. */
export function sizeOutput(item: Item): Record<string, unknown> {
	return {
		size_system: item.sizeSystem,
		size: item.size,
		size_width: item.sizeWidth,
		size_label: formatSize(item, 'long')
	};
}

/** One group of search_items: the shared fields, then the matching variants. */
export function toGroupRow(group: ItemGroup): Record<string, unknown> {
	return {
		group_id: group.groupId,
		category: group.category,
		section: group.section,
		name: group.name,
		brand: group.brand,
		model: group.model,
		variants: group.variants.map(toVariantRow)
	};
}

/** A label that tells variants apart: the name, then color and size. For contact sheets. */
export function variantLabel(item: Item): string {
	const parts = [item.color, formatSize(item, 'short')].filter((part): part is string =>
		Boolean(part)
	);
	return parts.length > 0 ? `${item.name} (${parts.join(', ')})` : item.name;
}

/** One compact row of an item, with its group fields. */
export function toSearchRow(item: Item): Record<string, unknown> {
	return {
		id: item.id,
		group_id: item.groupId,
		category: item.category,
		section: item.section,
		name: item.name,
		color: item.color,
		color_secondary: item.colorSecondary,
		brand: item.brand,
		model: item.model,
		...sizeOutput(item),
		quantity: item.quantity,
		unit: item.unit,
		status: item.status,
		tags: item.tags,
		has_photo: item.primaryPhotoId !== null,
		...(item.archivedAt ? { archived: true } : {})
	};
}

/** All fields of an item, for get_item, create_item, update_item and archive_item. */
export function toItemOutput(item: ItemDetail): Record<string, unknown> {
	return {
		id: item.id,
		group_id: item.groupId,
		category: item.category,
		section: item.section,
		name: item.name,
		brand: item.brand,
		model: item.model,
		color: item.color,
		color_secondary: item.colorSecondary,
		...sizeOutput(item),
		fit: item.fit,
		quantity: item.quantity,
		unit: item.unit,
		status: item.status,
		notes: item.notes,
		acquired_on: item.acquiredOn,
		tags: item.tags,
		archived_at: item.archivedAt,
		created_at: item.createdAt,
		updated_at: item.updatedAt,
		primary_photo_id: item.primaryPhotoId,
		photo_count: item.photos.length,
		other_variants: item.variants.map(toVariantRow)
	};
}

export function toSectionsOutput(categories: CategorySections[]): Record<string, unknown>[] {
	return categories.map((category) => ({
		category: category.category,
		label: category.label,
		count: category.count,
		sections: category.sections.map((section) => ({
			section: section.section,
			count: section.count,
			is_default: section.isDefault
		})),
		size_systems: sizeSystemsFor(category.category)
	}));
}

/** Every size system with its label and its sizes, for list_sections. */
export function toSizeSystemsOutput(): Record<string, unknown>[] {
	const extra: Partial<Record<SizeSystem, string>> = {
		waist: 'Waist 24 to 48, then x and the inseam 26 to 36 if known, for example "32x30" or "32"',
		bra: 'Band 28 to 50 and a cup of AA, A, B, C, D, DD, DDD, G, H, I, J, K, for example "38DD"',
		one_size: 'No size value',
		other: 'Free text, up to 40 characters, for what fits no list'
	};
	return (Object.keys(SIZE_SYSTEM_LABELS) as SizeSystem[]).map((system) => ({
		size_system: system,
		label: SIZE_SYSTEM_LABELS[system],
		...(extra[system] ? { sizes: extra[system] } : { sizes: sizeValues(system) }),
		...(system === 'womens_shoe' || system === 'mens_shoe'
			? { widths: 'size_width: narrow, wide or extra_wide. Null is regular' }
			: {})
	}));
}
