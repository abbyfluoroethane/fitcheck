// The logic of the style picker (components/shared/style-picker.svelte). Client and server.

import {
	STYLE_FIELDS,
	type ListField,
	heelClass,
	normalizeStyle,
	styleFieldsFor,
	styleLabel,
	type StyleField,
	type StyleOption,
	type StyleSpec
} from '../shared/styles';
import type { Category } from '../shared/types';

/**
 * How a list field asks for its value. It is set per field, not per list length, so a field
 * looks the same in every category (docs/ui.md, Rules > Look):
 * - segmented: 2 to 4 short options, an equal-width row
 * - chips: 5 to 8 options, wrapping chips
 * - select: a long list, a NativeSelect
 */
export type ListControl = 'segmented' | 'chips' | 'select';

export const LIST_CONTROLS: Record<ListField, ListControl> = {
	fit: 'segmented',
	rise: 'segmented',
	heel: 'segmented',
	length: 'chips',
	sleeve: 'chips',
	heelShape: 'chips',
	cut: 'select',
	silhouette: 'select',
	neckline: 'select'
};

/** What the picker holds: the text of each field. '' is not set. A number is the typed text. */
export type StyleState = Record<StyleField, string>;

/** Stored or posted style values, as the item or the form post has them. */
export type StyleStart = Partial<Record<StyleField, string | number | null | undefined>>;

/** The picker state with nothing chosen. */
export function emptyStyle(): StyleState {
	return Object.fromEntries(STYLE_FIELDS.map((field) => [field, ''])) as StyleState;
}

/** The picker state of stored values (an item) or posted values (a refused save). */
export function styleStateFrom(values: StyleStart): StyleState {
	const state = emptyStyle();
	for (const field of STYLE_FIELDS) {
		const value = values[field];
		if (value !== null && value !== undefined) state[field] = String(value);
	}
	return state;
}

/** The control of a list field (LIST_CONTROLS). A number field has none: it is 'select' here. */
export function listControl(spec: StyleSpec): ListControl {
	return spec.kind === 'list' ? LIST_CONTROLS[spec.field] : 'select';
}

/**
 * The options to show for a list field. A stored value that is not in the list of this category
 * (an item that moved) is added at the end, so the control shows it and the save keeps it.
 */
export function optionsWith(spec: StyleSpec, current: string): StyleOption[] {
	if (spec.kind !== 'list') return [];
	if (current === '' || spec.options.some((option) => option.value === current)) {
		return spec.options;
	}
	return [...spec.options, { value: current, label: styleLabel(spec.field, current) ?? current }];
}

/** The specs that the picker shows, optionally only some fields (the add-variant dialog: fit). */
export function pickerSpecs(
	category: Category | '',
	section: string,
	only?: readonly StyleField[]
): StyleSpec[] {
	const specs = styleFieldsFor(category, section);
	return only ? specs.filter((spec) => only.includes(spec.field)) : specs;
}

/**
 * The form fields that the picker posts: each field that it shows, '' when not set. A field that
 * it does not show is not posted, so an update leaves its stored value as it is.
 */
export function stylePost(state: StyleState, specs: readonly StyleSpec[]): Record<string, string> {
	return Object.fromEntries(specs.map((spec) => [spec.field, state[spec.field].trim()]));
}

/** The error of a typed number, or null when it is empty or good. */
export function numberError(
	field: StyleField,
	text: string,
	category: Category | '',
	section: string
): string | null {
	const check = normalizeStyle(field, text, category, section);
	return check.ok ? null : check.message;
}

/** The typed number in its clean form ("5 in" → "5"), or the text as it is when it is not good. */
export function cleanNumber(field: StyleField, text: string): string {
	const check = normalizeStyle(field, text);
	return check.ok ? (check.value === null ? '' : String(check.value)) : text;
}

/**
 * A new heel height. When the heel class is empty or was filled from the height, it follows the
 * height. `auto` says whether the heel class now comes from the height.
 */
export function withHeelHeight(
	state: StyleState,
	text: string,
	auto: boolean
): { state: StyleState; auto: boolean } {
	const next = { ...state, heelHeight: text };
	if (state.heel !== '' && !auto) return { state: next, auto: false };
	const check = normalizeStyle('heelHeight', text);
	if (check.ok && typeof check.value === 'number') {
		return { state: { ...next, heel: heelClass(check.value) }, auto: true };
	}
	// No good height: an auto-filled class goes with it.
	if (auto) return { state: { ...next, heel: '' }, auto: true };
	return { state: next, auto: false };
}

/** The shorts switch: inches (inseam) or a length from the list. */
export type ShortsMode = 'inches' | 'length';
export const SHORTS_MODE_KEY = 'fitcheck:shorts-length-mode';

export function isShortsMode(value: unknown): value is ShortsMode {
	return value === 'inches' || value === 'length';
}

/** True when the specs offer both length and inseam (shorts): the picker shows the switch. */
export function hasShortsSwitch(specs: readonly StyleSpec[]): boolean {
	const fields = specs.map((spec) => spec.field);
	return fields.includes('length') && fields.includes('inseam');
}

/** The mode to start on: the one that has a value, else the remembered one, else inches. */
export function startShortsMode(state: StyleState, remembered: string | null): ShortsMode {
	if (state.inseam !== '' && state.length === '') return 'inches';
	if (state.length !== '' && state.inseam === '') return 'length';
	return isShortsMode(remembered) ? remembered : 'inches';
}

/**
 * The specs to show. With the shorts switch, only the field of the mode, unless both have a
 * value: then both show and the switch hides (showsShortsSwitch).
 */
export function visibleSpecs(
	specs: readonly StyleSpec[],
	mode: ShortsMode,
	state: StyleState
): StyleSpec[] {
	if (!hasShortsSwitch(specs) || bothLengths(state)) return [...specs];
	const hidden: StyleField = mode === 'inches' ? 'length' : 'inseam';
	return specs.filter((spec) => spec.field !== hidden);
}

const bothLengths = (state: StyleState) => state.length !== '' && state.inseam !== '';

export function showsShortsSwitch(specs: readonly StyleSpec[], state: StyleState): boolean {
	return hasShortsSwitch(specs) && !bothLengths(state);
}

/** True when any style field has a value. */
export function hasStyle(state: StyleState): boolean {
	return STYLE_FIELDS.some((field) => state[field].trim() !== '');
}
