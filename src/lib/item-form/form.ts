// Form logic that the quick add screen and the item screen share. Plain functions, no SvelteKit.
// Client code imports this file, so it must not import server code (types only).

import { DEFAULT_SECTIONS } from '../shared/sections';
import { STYLE_FIELDS } from '../shared/styles';
import {
	CATEGORIES,
	type Category,
	type CategorySections,
	type ItemCreate,
	type ItemUpdate
} from '../shared/types';

/** The same shape as ValidationIssue in server/errors. Repeated here to keep this file client-safe. */
export interface FormIssue {
	path: string;
	message: string;
}

/** The radio value that means "use the text field for a new section". */
export const OTHER_SECTION = '__other';

/** Key of the issue map for an issue that has no field. */
export const FORM_LEVEL = '_form';

/** Reads a text field. Gives '' when the field is absent or is a file. */
export function formText(data: FormData, name: string): string {
	const value = data.get(name);
	return typeof value === 'string' ? value : '';
}

/** Reads a text field. Gives null when it is empty or blank. */
function formTextOrNull(data: FormData, name: string): string | null {
	const value = formText(data, name).trim();
	return value === '' ? null : value;
}

/** Reads the quantity field. Absent or blank gives undefined. Text that is not a number gives NaN, for the schema to refuse. */
function formQuantity(data: FormData): number | undefined {
	const value = formText(data, 'quantity').trim();
	return value === '' ? undefined : Number(value);
}

/** Splits one text field on commas. Drops empty parts. Case and duplicates stay: the service cleans them. */
export function parseTags(text: string): string[] {
	return text
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part !== '');
}

/** Gives the section text: the radio value, or the "other" text field when the radio says so. */
export function readSection(data: FormData): string {
	const chosen = formText(data, 'section').trim();
	if (chosen === OTHER_SECTION || chosen === '') return formText(data, 'sectionOther').trim();
	return chosen;
}

/** FormData to input for ItemService.create. Empty optional fields become null. */
export function itemCreateFromForm(data: FormData): ItemCreate {
	const input: ItemCreate = {
		category: formText(data, 'category') as Category,
		section: readSection(data),
		name: formText(data, 'name'),
		brand: formTextOrNull(data, 'brand'),
		model: formTextOrNull(data, 'model'),
		color: formText(data, 'color'),
		colorSecondary: formTextOrNull(data, 'colorSecondary'),
		sizeSystem: formTextOrNull(data, 'sizeSystem') as ItemCreate['sizeSystem'],
		size: formTextOrNull(data, 'size'),
		sizeWidth: formTextOrNull(data, 'sizeWidth') as ItemCreate['sizeWidth'],
		fitNotes: formTextOrNull(data, 'fitNotes'),
		notes: formText(data, 'notes'),
		acquiredOn: formTextOrNull(data, 'acquiredOn'),
		tags: parseTags(formText(data, 'tags'))
	};
	// An empty status means "use the default". An unknown one is left for the schema to refuse.
	// The style picker posts only the fields that the category offers. The service checks them.
	for (const field of STYLE_FIELDS) {
		if (data.has(field)) input[field] = formTextOrNull(data, field);
	}
	const status = formText(data, 'status');
	if (status !== '') input.status = status as ItemCreate['status'];
	// An empty location means "the default". An empty wear means "clean".
	const locationId = formText(data, 'locationId').trim();
	if (locationId !== '') input.locationId = locationId;
	const wear = formText(data, 'wear');
	if (wear !== '') input.wear = wear;
	const quantity = formQuantity(data);
	if (quantity !== undefined) input.quantity = quantity;
	// An empty unit means "pick from the section" (defaultUnit in the service).
	const unit = formText(data, 'unit');
	if (unit !== '') input.unit = unit as ItemCreate['unit'];
	return input;
}

const NULLABLE_FIELDS = [
	'brand',
	'model',
	'colorSecondary',
	'sizeSystem',
	'size',
	'sizeWidth',
	// Style fields: the picker posts only those it shows, so a value that the category does not
	// offer stays as it is. '' clears a field.
	...STYLE_FIELDS,
	'fitNotes',
	// '' clears a fit status set by hand, so the size infers it again.
	'fitStatus',
	'acquiredOn'
] as const;
const TEXT_FIELDS = ['name', 'color', 'notes'] as const;

/**
 * FormData to input for ItemService.update. A field that the form does not send stays out of the
 * patch, so it does not change. An empty nullable field becomes null.
 */
export function itemUpdateFromForm(data: FormData): ItemUpdate {
	const patch: ItemUpdate = {};
	if (data.has('category')) patch.category = formText(data, 'category') as Category;
	if (data.has('status')) patch.status = formText(data, 'status') as ItemUpdate['status'];
	if (data.has('section') || data.has('sectionOther')) patch.section = readSection(data);
	for (const field of TEXT_FIELDS) {
		if (data.has(field)) patch[field] = formText(data, field);
	}
	for (const field of NULLABLE_FIELDS) {
		if (data.has(field)) Object.assign(patch, { [field]: formTextOrNull(data, field) });
	}
	if (data.has('tags')) patch.tags = parseTags(formText(data, 'tags'));
	// Location and wear belong to this variant. An empty value leaves them as they are.
	const locationId = formText(data, 'locationId').trim();
	if (locationId !== '') patch.locationId = locationId;
	if (formText(data, 'wear') !== '') patch.wear = formText(data, 'wear');
	const quantity = formQuantity(data);
	if (quantity !== undefined) patch.quantity = quantity;
	if (formText(data, 'unit') !== '') patch.unit = formText(data, 'unit') as ItemUpdate['unit'];
	return patch;
}

/** Issues to a map of field name to message. The first issue of a field wins. */
export function issuesToMap(issues: readonly FormIssue[]): Record<string, string> {
	const map: Record<string, string> = {};
	for (const issue of issues) {
		const field = issue.path === '' ? FORM_LEVEL : issue.path.split('.')[0];
		if (!(field in map)) map[field] = issue.message;
	}
	return map;
}

/** The typed text values of a form, to show again after an error. Files are left out. */
export function formValues(data: FormData): Record<string, string> {
	const values: Record<string, string> = {};
	for (const [key, value] of data.entries()) {
		if (typeof value === 'string') values[key] = value;
	}
	return values;
}

/** True when `value` is a category. */
export function isCategory(value: unknown): value is Category {
	return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

/**
 * The sections to offer for a category: the default sections first, then other sections in use
 * (from ItemService.listSections), A to Z.
 */
export function sectionsForCategory(
	category: Category,
	inUse: readonly CategorySections[]
): string[] {
	const names: string[] = [...DEFAULT_SECTIONS[category]];
	const seen = new Set(names.map((name) => name.toLowerCase()));
	const extra: string[] = [];
	for (const group of inUse) {
		if (group.category !== category) continue;
		for (const { section } of group.sections) {
			if (seen.has(section.toLowerCase())) continue;
			seen.add(section.toLowerCase());
			extra.push(section);
		}
	}
	extra.sort((a, b) => a.localeCompare(b));
	return [...names, ...extra];
}
