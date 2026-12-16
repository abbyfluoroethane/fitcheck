// The logic of the size picker (components/shared/size-picker.svelte). Client and server.

import {
	SIZE_SYSTEMS,
	hasWidth,
	isSizeSystem,
	isSizeWidth,
	sizeSystemsFor,
	sizeValues,
	splitBra,
	splitWaist,
	type SizeFields,
	type SizeSystem
} from '../shared/sizes';
import type { Category } from '../shared/types';

/** A list this long or shorter shows as chips. A longer one is a dropdown. */
export const MAX_CHIPS = 14;

/** How the picker asks for the value of a system. */
export type PickerKind = 'chips' | 'select' | 'waist' | 'bra' | 'one' | 'text';

export function pickerKind(system: SizeSystem): PickerKind {
	switch (system) {
		case 'waist':
			return 'waist';
		case 'bra':
			return 'bra';
		case 'one_size':
			return 'one';
		case 'other':
			return 'text';
		default:
			return sizeValues(system).length > MAX_CHIPS ? 'select' : 'chips';
	}
}

/** What the picker holds. The parts of waist and bra are apart while the user picks them. */
export interface PickerState {
	system: SizeSystem;
	/** The value of a chips, select or text system. 'one' when one_size is chosen. */
	value: string;
	waist: string;
	inseam: string;
	band: string;
	cup: string;
	/** '' is a regular width. */
	width: string;
}

const empty = (system: SizeSystem): PickerState => ({
	system,
	value: '',
	waist: '',
	inseam: '',
	band: '',
	cup: '',
	width: ''
});

/** The key of the system that the user picked last for a category. */
export const rememberKey = (category: Category | '') => `fitcheck:size-system:${category || 'any'}`;

/** The system to start on: the remembered one when the category offers it, else the default. */
export function preferredSystem(
	category: Category | '',
	section: string,
	remembered: string | null
): SizeSystem {
	const offered = sizeSystemsFor(category, section);
	if (isSizeSystem(remembered) && offered.includes(remembered) && remembered !== 'other') {
		return remembered;
	}
	return offered[0];
}

/** The picker state of a stored size. With no size it starts on `fallback` with nothing chosen. */
export function pickerFrom(fields: SizeFields, fallback: SizeSystem): PickerState {
	const { sizeSystem: system, size, sizeWidth } = fields;
	if (!system) return empty(fallback);
	const state = empty(system);
	state.width = sizeWidth ?? '';
	if (system === 'waist') Object.assign(state, splitWaist(size));
	else if (system === 'bra') Object.assign(state, splitBra(size));
	else if (system === 'one_size') state.value = 'one';
	else state.value = size ?? '';
	return state;
}

/** The size fields of a form post, for the picker to show them again after a refused save. */
export function sizeFieldsFromPost(values: Record<string, string>): SizeFields {
	return {
		sizeSystem: isSizeSystem(values.sizeSystem) ? values.sizeSystem : null,
		size: values.size || null,
		sizeWidth: isSizeWidth(values.sizeWidth) ? values.sizeWidth : null
	};
}

/** The state with another system. The value goes, because it belongs to the old system. */
export function switchSystem(state: PickerState, system: SizeSystem): PickerState {
	if (system === state.system) return state;
	const next = empty(system);
	if (hasWidth(system) && hasWidth(state.system)) next.width = state.width;
	return next;
}

/** The same system with nothing chosen: for the next item of quick add. */
export function clearChoice(state: PickerState): PickerState {
	return empty(state.system);
}

/** True when the user chose or typed any part of a size. */
export function hasChoice(state: PickerState): boolean {
	switch (pickerKind(state.system)) {
		case 'waist':
			return state.waist !== '' || state.inseam !== '';
		case 'bra':
			return state.band.trim() !== '' || state.cup !== '';
		case 'text':
			return state.value.trim() !== '';
		default:
			return state.value !== '';
	}
}

/**
 * The form fields that the picker posts. With nothing chosen they are empty: the item has no
 * size. A part of a waist or a bra posts too, so the server says what is missing.
 */
export function pickerPost(state: PickerState): {
	sizeSystem: string;
	size: string;
	sizeWidth: string;
} {
	if (!hasChoice(state)) return { sizeSystem: '', size: '', sizeWidth: '' };
	let size: string;
	switch (pickerKind(state.system)) {
		case 'waist':
			size = state.inseam ? `${state.waist}x${state.inseam}` : state.waist;
			break;
		case 'bra':
			size = `${state.band.trim()}${state.cup}`;
			break;
		case 'one':
			size = '';
			break;
		default:
			size = state.value.trim();
	}
	return {
		sizeSystem: state.system,
		size,
		sizeWidth: hasWidth(state.system) ? state.width : ''
	};
}

/** The systems for the dropdown: those of the category, and the current one when it is not. */
export function pickerSystems(
	category: Category | '',
	section: string,
	current: SizeSystem
): SizeSystem[] {
	const offered = sizeSystemsFor(category, section);
	if (offered.includes(current)) return offered;
	const other = offered.indexOf('other');
	return [...offered.slice(0, other), current, ...offered.slice(other)].filter(
		(system, index, list) => list.indexOf(system) === index && SIZE_SYSTEMS.includes(system)
	);
}
