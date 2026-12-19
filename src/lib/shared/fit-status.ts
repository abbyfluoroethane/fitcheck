// Fit status: how a variant fits the user now. Client and server. See issue 3.
//
// Fit status is not the `fit` style field. Fit is the cut of the garment (fitted, regular, loose,
// oversized). Fit status says whether this one item fits this person today.
//
// A variant gets a fit status two ways:
// - inferred: its size compared with the user's current size in the same size system.
// - manual: the user set it. A manual value always wins. Inference never changes it.

import {
	BRA_CUPS,
	SIZE_SYSTEMS,
	sizeValues,
	splitBra,
	splitWaist,
	type SizeFields,
	type SizeSystem
} from './sizes';

export const FIT_STATUSES = ['too_small', 'snug', 'fits', 'loose', 'too_big'] as const;
export type FitStatus = (typeof FIT_STATUSES)[number];

export const FIT_STATUS_LABELS: Record<FitStatus, string> = {
	too_small: 'Too small',
	snug: 'Snug',
	fits: 'Fits',
	loose: 'Loose',
	too_big: 'Too big'
};

/** What each value means, for hints and the MCP tool descriptions. */
export const FIT_STATUS_HINTS: Record<FitStatus, string> = {
	too_small: 'does not fit',
	snug: 'wearable, but tight',
	fits: 'fits',
	loose: 'wearable, but big',
	too_big: 'does not fit'
};

export const FIT_SOURCES = ['inferred', 'manual'] as const;
export type FitSource = (typeof FIT_SOURCES)[number];

/** The values that mean "can wear it now". */
export const WEARABLE: readonly FitStatus[] = ['snug', 'fits', 'loose'];
/** The values that mean "does not fit": the outgrown pile. */
export const OUTGROWN: readonly FitStatus[] = ['too_small', 'too_big'];

/**
 * The words a fit status filter takes: each value, and three shortcuts. `wearable` is snug, fits
 * and loose. `outgrown` is too small and too big. `unknown` is a variant with no fit status.
 */
export const FIT_STATUS_SHORTCUTS = ['wearable', 'outgrown', 'unknown'] as const;
export type FitStatusShortcut = (typeof FIT_STATUS_SHORTCUTS)[number];
export const FIT_STATUS_FILTER_VALUES = [...FIT_STATUSES, ...FIT_STATUS_SHORTCUTS] as const;

export function isFitStatus(value: unknown): value is FitStatus {
	return typeof value === 'string' && (FIT_STATUSES as readonly string[]).includes(value);
}

/** "Too small", "too-small", "TOO_SMALL" → too_small. "fit" → fits. Null when none matches. */
export function findFitStatus(raw: string): FitStatus | null {
	const key = raw
		.trim()
		.toLowerCase()
		.replace(/[^a-z]+/g, '_')
		.replace(/^_|_$/g, '');
	if (key === 'fit' || key === 'fitting') return 'fits';
	return isFitStatus(key) ? key : null;
}

/** The fit status values that a filter word stands for, and whether it takes unknown. */
export interface FitStatusMatch {
	statuses: FitStatus[];
	unknown: boolean;
}

/**
 * Reads the words of a fit status filter. Each is a value, a label or a shortcut. Gives null when
 * a word is none of them.
 */
export function readFitStatusFilter(words: readonly string[]): FitStatusMatch | null {
	const statuses = new Set<FitStatus>();
	let unknown = false;
	for (const word of words) {
		const key = word.trim().toLowerCase();
		if (key === 'wearable') WEARABLE.forEach((value) => statuses.add(value));
		else if (key === 'outgrown') OUTGROWN.forEach((value) => statuses.add(value));
		else if (key === 'unknown' || key === 'none') unknown = true;
		else {
			const value = findFitStatus(key);
			if (!value) return null;
			statuses.add(value);
		}
	}
	return { statuses: FIT_STATUSES.filter((value) => statuses.has(value)), unknown };
}

export const FIT_STATUS_FILTER_MESSAGE = `Choose from: ${FIT_STATUS_FILTER_VALUES.join(', ')}`;

/** The user's current size in each size system that has one. */
export type CurrentSizes = Partial<Record<SizeSystem, string>>;

/** The systems that can hold a current size. One size and Other have no order. */
export const CURRENT_SIZE_SYSTEMS = SIZE_SYSTEMS.filter(
	(system): system is Exclude<SizeSystem, 'one_size' | 'other'> =>
		system !== 'one_size' && system !== 'other'
);

const sign = (n: number): -1 | 0 | 1 => (n < 0 ? -1 : n > 0 ? 1 : 0);

/**
 * Compares a size with the current size of the same system: -1 smaller, 0 the same, 1 bigger.
 * Null when they cannot be compared: another system, a size that is not in the list, or a bra
 * whose band and cup go opposite ways (a sister size). The shoe width does not count. A waist
 * compares the waist only, not the inseam.
 */
export function compareToCurrent(
	size: SizeFields,
	current: string,
	system: SizeSystem
): -1 | 0 | 1 | null {
	if (size.sizeSystem !== system || !size.size) return null;
	if (system === 'waist') {
		const a = Number(splitWaist(size.size).waist);
		const b = Number(splitWaist(current).waist);
		return a && b ? sign(a - b) : null;
	}
	if (system === 'bra') {
		const a = splitBra(size.size);
		const b = splitBra(current);
		if (!a.band || !b.band) return null;
		const band = sign(Number(a.band) - Number(b.band));
		const cups = BRA_CUPS as readonly string[];
		const cup = sign(cups.indexOf(a.cup) - cups.indexOf(b.cup));
		if (band !== 0 && cup !== 0 && band !== cup) return null;
		return band !== 0 ? band : cup;
	}
	const list = sizeValues(system);
	const a = list.indexOf(size.size);
	const b = list.indexOf(current);
	return a === -1 || b === -1 ? null : sign(a - b);
}

/**
 * The fit status that the current sizes give a size: smaller is too small, the same fits, bigger
 * is too big. Null when the system has no current size, or the sizes cannot be compared. There is
 * no inference across systems.
 */
export function inferFitStatus(size: SizeFields, currentSizes: CurrentSizes): FitStatus | null {
	if (!size.sizeSystem) return null;
	const current = currentSizes[size.sizeSystem];
	if (!current) return null;
	const order = compareToCurrent(size, current, size.sizeSystem);
	if (order === null) return null;
	return order < 0 ? 'too_small' : order > 0 ? 'too_big' : 'fits';
}

export interface FitStatusFields {
	fitStatus: FitStatus | null;
	fitStatusSource: FitSource | null;
}

export const NO_FIT_STATUS: FitStatusFields = { fitStatus: null, fitStatusSource: null };

/**
 * The fit status to store after a write. `input` is the fit status of the write: absent keeps a
 * manual value, null clears a manual value, a value sets it by hand. Without a manual value, the
 * status comes from the size and the current sizes.
 */
export function resolveFitStatus(
	input: FitStatus | null | undefined,
	size: SizeFields,
	currentSizes: CurrentSizes,
	before: FitStatusFields = NO_FIT_STATUS
): FitStatusFields {
	if (input) return { fitStatus: input, fitStatusSource: 'manual' };
	// Only the two fit status fields: `before` can be a whole item row, and the caller merges
	// the result into its changes.
	if (input === undefined && before.fitStatusSource === 'manual') {
		return { fitStatus: before.fitStatus, fitStatusSource: before.fitStatusSource };
	}
	const inferred = inferFitStatus(size, currentSizes);
	return inferred
		? { fitStatus: inferred, fitStatusSource: 'inferred' }
		: { fitStatus: null, fitStatusSource: null };
}

/** "Fits", or "Fits (inferred)" when the value came from the current size. Null when unknown. */
export function fitStatusText(fields: FitStatusFields): string | null {
	if (!fields.fitStatus) return null;
	const label = FIT_STATUS_LABELS[fields.fitStatus];
	return fields.fitStatusSource === 'inferred' ? `${label} (inferred)` : label;
}
