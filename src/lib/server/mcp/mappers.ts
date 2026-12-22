// The one place that maps between MCP names (snake_case) and service names (camelCase).
// Tool inputs go through toItemCreate, toItemUpdate and toFilters. Items go out through
// toItemOutput and toSearchRow. Each item output has the location name, so these take a
// LocationNames map (id to name) that tools.ts makes.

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
import {
	LIST_FIELDS,
	SHARED_STYLE_FIELDS,
	STYLE_FIELD_KEYS,
	STYLE_FIELD_LABELS,
	STYLE_FIELDS,
	styleFieldsFor,
	styleRows,
	type StyleField,
	type StyleSpec
} from '../../shared/styles';
import type { ValidationIssue } from '../errors';
import {
	FIT_STATUS_HINTS,
	FIT_STATUS_LABELS,
	FIT_STATUS_SHORTCUTS,
	FIT_STATUSES,
	fitStatusText,
	type FitStatus
} from '../../shared/fit-status';
import {
	formatLength,
	fromCm,
	MEASUREMENT_LABELS,
	type Measurement,
	type MeasurementInput,
	type Profile,
	type ProfileUpdate
} from '../../shared/profile';
import type { Location } from '../../shared/locations';

/** Location names by id. tools.ts makes it from LocationService.list. */
export type LocationNames = ReadonlyMap<string, string>;

/** Makes the LocationNames of a list of locations. */
export function locationNames(locations: readonly Pick<Location, 'id' | 'name'>[]): LocationNames {
	return new Map(locations.map((entry) => [entry.id, entry.name]));
}

/** Where a variant is and its wear state, for the MCP output. */
export function wearOutput(item: Item, names: LocationNames): Record<string, unknown> {
	return {
		location: names.get(item.locationId) ?? null,
		wear: item.wear,
		last_worn_at: item.lastWornAt
	};
}

/** Changes one camelCase name to snake_case. `colorSecondary` becomes `color_secondary`. */
export function toSnake(name: string): string {
	return name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/** Changes a dot path of service field names to MCP field names. `tags.0` stays `tags.0`. */
export function issuePathToSnake(path: string): string {
	return path.split('.').map(toSnake).join('.');
}

/** The hint for a fit that is not in the list. Fit was free text before style fields. */
export const FIT_NOTES_HINT = 'Put free text about the fit in fit_notes';

/**
 * Makes the text of a ValidationError with MCP field names. A style message drops its own label
 * ("Cut: choose one of …"), since the field name comes first. A bad fit gets FIT_NOTES_HINT.
 */
export function issuesText(issues: readonly ValidationIssue[]): string {
	return issues
		.map((issue) => {
			const label = STYLE_FIELD_LABELS[issue.path as StyleField];
			const message =
				label && issue.message.startsWith(`${label}: `)
					? issue.message.slice(label.length + 2)
					: issue.message;
			const hint = issue.path === 'fit' ? `. ${FIT_NOTES_HINT}` : '';
			return (issue.path ? `${issuePathToSnake(issue.path)}: ` : '') + message + hint;
		})
		.join('. ');
}

type StyleInput = {
	fit?: string | null;
	fit_notes?: string | null;
	cut?: string | null;
	rise?: string | null;
	length?: string | null;
	inseam?: number | null;
	silhouette?: string | null;
	neckline?: string | null;
	sleeve?: string | null;
	heel?: string | null;
	heel_shape?: string | null;
	heel_height?: number | null;
	platform_height?: number | null;
};

/** The item fields of create_item and update_item, as the MCP tools take them. */
export interface ItemFieldsInput extends StyleInput {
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
	fit_status?: FitStatus | null;
	quantity?: number;
	unit?: ItemCreate['unit'];
	status?: ItemCreate['status'];
	notes?: string;
	acquired_on?: string | null;
	tags?: string[];
	/** clean, dirty or worn. The item service reads "worn" as dirty. */
	wear?: string;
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
		fitNotes: input.fit_notes,
		cut: input.cut,
		rise: input.rise,
		length: input.length,
		inseam: input.inseam,
		silhouette: input.silhouette,
		neckline: input.neckline,
		sleeve: input.sleeve,
		heel: input.heel,
		heelShape: input.heel_shape,
		heelHeight: input.heel_height,
		platformHeight: input.platform_height,
		fitStatus: input.fit_status,
		quantity: input.quantity,
		unit: input.unit,
		status: input.status,
		notes: input.notes,
		acquiredOn: input.acquired_on,
		tags: input.tags,
		wear: input.wear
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

/**
 * The fields of add_variant. The group fields and the shared style fields are dropped: they come
 * from the base item.
 */
export function toVariantCreate(input: ItemFieldsInput): VariantCreate {
	const fields: Record<string, unknown> = { ...toItemFields(input) };
	for (const key of ['category', 'section', 'name', 'brand', 'model', ...SHARED_STYLE_FIELDS]) {
		delete fields[key];
	}
	return fields;
}

/**
 * The filters that search_items and contact_sheet take. toFilters leaves out location and wear:
 * tools.ts sets them, because the default location comes from the profile.
 */
export interface FiltersInput {
	text?: string;
	category?: ItemFilters['category'];
	section?: string;
	color?: string;
	size_system?: SizeSystem;
	size?: string;
	tag?: string;
	status?: ItemFilters['status'];
	fit?: string | string[];
	cut?: string | string[];
	rise?: string | string[];
	length?: string | string[];
	silhouette?: string | string[];
	neckline?: string | string[];
	sleeve?: string | string[];
	heel?: string | string[];
	heel_shape?: string | string[];
	fit_status?: string | string[];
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
		fitStatus: input.fit_status,
		...Object.fromEntries(
			LIST_FIELDS.map((field) => [field, input[STYLE_FIELD_KEYS[field] as keyof FiltersInput]])
		),
		includeArchived: input.include_archived ?? false,
		limit
	};
	for (const key of Object.keys(filters) as (keyof ItemFilters)[]) {
		if (filters[key] === undefined) delete filters[key];
	}
	return filters;
}

/** One variant inside a group of search_items: only the fields that differ in a group. */
export function toVariantRow(item: Item, names: LocationNames): Record<string, unknown> {
	return {
		id: item.id,
		color: item.color,
		color_secondary: item.colorSecondary,
		...sizeOutput(item),
		...(item.fit ? { fit: item.fit } : {}),
		...(item.fitStatus ? fitStatusOutput(item) : {}),
		quantity: item.quantity,
		unit: item.unit,
		status: item.status,
		...wearOutput(item, names),
		tags: item.tags,
		has_photo: item.primaryPhotoId !== null,
		...(item.archivedAt ? { archived: true } : {})
	};
}

/** The style fields of an item that are set, by snake_case key. Keys as stored, inches. */
function setStyles(item: Item, fields: readonly StyleField[]): Record<string, unknown> {
	return Object.fromEntries(
		fields.flatMap((field) =>
			item[field] === null ? [] : [[STYLE_FIELD_KEYS[field], item[field]]]
		)
	);
}

/**
 * All style fields of an item for the MCP output, by snake_case key, then `style`: one
 * "Label: value" line for each set field, or null when none is set.
 */
export function styleOutput(item: Item): Record<string, unknown> {
	const rows = styleRows(item);
	return {
		...Object.fromEntries(STYLE_FIELDS.map((field) => [STYLE_FIELD_KEYS[field], item[field]])),
		fit_notes: item.fitNotes,
		style: rows.length > 0 ? rows.map((row) => `${row.label}: ${row.value}`).join('\n') : null
	};
}

/**
 * The fit status of an item for the MCP output: the value and where it came from. Unknown is
 * null.
 */
export function fitStatusOutput(item: Item): Record<string, unknown> {
	return { fit_status: item.fitStatus, fit_status_source: item.fitStatusSource };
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
export function toGroupRow(group: ItemGroup, names: LocationNames): Record<string, unknown> {
	return {
		group_id: group.groupId,
		category: group.category,
		section: group.section,
		name: group.name,
		brand: group.brand,
		model: group.model,
		...setStyles(group.variants[0], SHARED_STYLE_FIELDS),
		variants: group.variants.map((variant) => toVariantRow(variant, names))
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
export function toSearchRow(item: Item, names: LocationNames): Record<string, unknown> {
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
		...setStyles(item, STYLE_FIELDS),
		...(item.fitStatus ? fitStatusOutput(item) : {}),
		quantity: item.quantity,
		unit: item.unit,
		status: item.status,
		...wearOutput(item, names),
		tags: item.tags,
		has_photo: item.primaryPhotoId !== null,
		...(item.archivedAt ? { archived: true } : {})
	};
}

/** All fields of an item, for get_item, create_item, update_item and archive_item. */
export function toItemOutput(item: ItemDetail, names: LocationNames): Record<string, unknown> {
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
		...styleOutput(item),
		...fitStatusOutput(item),
		fit_status_label: fitStatusText(item),
		quantity: item.quantity,
		unit: item.unit,
		status: item.status,
		...wearOutput(item, names),
		notes: item.notes,
		acquired_on: item.acquiredOn,
		tags: item.tags,
		archived_at: item.archivedAt,
		created_at: item.createdAt,
		updated_at: item.updatedAt,
		primary_photo_id: item.primaryPhotoId,
		photo_count: item.photos.length,
		other_variants: item.variants.map((variant) => toVariantRow(variant, names))
	};
}

/**
 * The style fields of a category or section for list_sections: the snake_case field name, then
 * the value keys of a list, or the range of a number.
 */
export function styleFieldsOutput(specs: StyleSpec[]): Record<string, unknown> {
	return Object.fromEntries(
		specs.map((spec) => [
			STYLE_FIELD_KEYS[spec.field],
			spec.kind === 'list'
				? spec.options.map((option) => option.value)
				: `inches, ${spec.min} to ${spec.max}, step ${spec.step}`
		])
	);
}

/** True when two field lists are the same, values too. */
function sameSpecs(a: StyleSpec[], b: StyleSpec[]): boolean {
	return JSON.stringify(styleFieldsOutput(a)) === JSON.stringify(styleFieldsOutput(b));
}

/**
 * Each category with its sections, size systems and style fields. A section whose name changes
 * the style fields (shorts, leggings, skirts, dresses) has its own style_fields.
 */
export function toSectionsOutput(categories: CategorySections[]): Record<string, unknown>[] {
	return categories.map((category) => {
		const base = styleFieldsFor(category.category);
		return {
			category: category.category,
			label: category.label,
			count: category.count,
			sections: category.sections.map((section) => {
				const own = styleFieldsFor(category.category, section.section);
				return {
					section: section.section,
					count: section.count,
					is_default: section.isDefault,
					...(sameSpecs(own, base) ? {} : { style_fields: styleFieldsOutput(own) })
				};
			}),
			size_systems: sizeSystemsFor(category.category),
			style_fields: styleFieldsOutput(base)
		};
	});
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

/** The fit status values with their meaning and the filter shortcuts, for list_sections. */
export function toFitStatusesOutput(): Record<string, unknown> {
	return {
		values: FIT_STATUSES.map((value) => ({
			fit_status: value,
			label: FIT_STATUS_LABELS[value],
			meaning: FIT_STATUS_HINTS[value]
		})),
		filter_shortcuts: Object.fromEntries(
			FIT_STATUS_SHORTCUTS.map((shortcut) => [
				shortcut,
				shortcut === 'wearable'
					? 'snug, fits, loose'
					: shortcut === 'outgrown'
						? 'too_small, too_big'
						: 'no fit status'
			])
		)
	};
}

/** One measurement for the MCP output: in the unit of the profile, and in cm. */
function measurementOutput(
	entry: Measurement,
	unit: Profile['lengthUnit']
): Record<string, unknown> {
	return {
		id: entry.id,
		kind: entry.kind,
		value: fromCm(entry.valueCm, unit),
		unit,
		value_cm: entry.valueCm,
		label: `${MEASUREMENT_LABELS[entry.kind]}: ${formatLength(entry.valueCm, unit)}`,
		measured_on: entry.measuredOn
	};
}

/** One location for list_locations, create_location and rename_location. */
export function toLocationOutput(
	entry: Location,
	currentId: string | null
): Record<string, unknown> {
	return {
		id: entry.id,
		name: entry.name,
		default: entry.isDefault,
		current: entry.id === currentId,
		...(entry.itemCount === undefined ? {} : { item_count: entry.itemCount }),
		...(entry.archivedAt ? { archived_at: entry.archivedAt } : {})
	};
}

/** The profile for get_profile and update_profile. A null current_location is everywhere. */
export function toProfileOutput(profile: Profile, names: LocationNames): Record<string, unknown> {
	const current = profile.currentLocationId;
	return {
		current_location: current === null ? null : (names.get(current) ?? null),
		current_location_id: current,
		length_unit: profile.lengthUnit,
		measurements: profile.latest.map((entry) => measurementOutput(entry, profile.lengthUnit)),
		history: profile.history.map((entry) => measurementOutput(entry, profile.lengthUnit)),
		current_sizes: Object.fromEntries(
			profile.currentSizes.map((entry) => [entry.sizeSystem, entry.size])
		)
	};
}

/**
 * The update_profile input, as the MCP tool takes it. tools.ts turns current_location (an id or a
 * name) into an id first, and gives it to toProfileUpdate.
 */
export interface ProfileInput {
	length_unit?: Profile['lengthUnit'];
	add_measurements?: {
		kind: MeasurementInput['kind'];
		value: number;
		unit?: Profile['lengthUnit'];
		measured_on?: string;
	}[];
	remove_measurement_ids?: string[];
	current_sizes?: Partial<Record<SizeSystem, string | null | undefined>>;
}

export function toProfileUpdate(
	input: ProfileInput,
	currentLocationId?: string | null
): ProfileUpdate {
	const update: ProfileUpdate = {};
	if (currentLocationId !== undefined) update.currentLocationId = currentLocationId;
	if (input.length_unit) update.lengthUnit = input.length_unit;
	if (input.add_measurements) {
		update.addMeasurements = input.add_measurements.map((entry) => ({
			kind: entry.kind,
			value: entry.value,
			unit: entry.unit,
			measuredOn: entry.measured_on
		}));
	}
	if (input.remove_measurement_ids) update.removeMeasurements = input.remove_measurement_ids;
	if (input.current_sizes) {
		update.currentSizes = Object.fromEntries(
			Object.entries(input.current_sizes).filter(([, value]) => value !== undefined)
		);
	}
	return update;
}
