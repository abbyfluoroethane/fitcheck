// Style fields: fit, cut, rise, length, silhouette, neckline, sleeve, heel and the numbers in
// inches. The lists, the fields that each category offers, and the parse, check and display of a
// value. Client and server. See docs/work-packages/F-styles.md.
//
// A list field stores a key, such as `wide_leg`. A number field stores inches. Fit and fit notes
// belong to each variant. Every other style field is shared by a variant group.

import type { Category } from './types';

export const STYLE_FIELDS = [
	'fit',
	'cut',
	'rise',
	'length',
	'inseam',
	'silhouette',
	'neckline',
	'sleeve',
	'heel',
	'heelShape',
	'heelHeight',
	'platformHeight'
] as const;
export type StyleField = (typeof STYLE_FIELDS)[number];

export const NUMBER_FIELDS = ['inseam', 'heelHeight', 'platformHeight'] as const;
export type NumberField = (typeof NUMBER_FIELDS)[number];
export type ListField = Exclude<StyleField, NumberField>;
export const LIST_FIELDS = STYLE_FIELDS.filter(
	(field): field is ListField => !(NUMBER_FIELDS as readonly string[]).includes(field)
);

/** The style fields that every variant of a group shares: all but fit. */
export const SHARED_STYLE_FIELDS = STYLE_FIELDS.filter(
	(field): field is Exclude<StyleField, 'fit'> => field !== 'fit'
);

/** The style values of an item. Null: not set. */
export type StyleValues = {
	[K in StyleField]: K extends NumberField ? number | null : string | null;
};

export const NO_STYLE: StyleValues = Object.fromEntries(
	STYLE_FIELDS.map((field) => [field, null])
) as StyleValues;

export const STYLE_FIELD_LABELS: Record<StyleField, string> = {
	fit: 'Fit',
	cut: 'Cut',
	rise: 'Rise',
	length: 'Length',
	inseam: 'Inseam',
	silhouette: 'Silhouette',
	neckline: 'Neckline',
	sleeve: 'Sleeve',
	heel: 'Heel',
	heelShape: 'Heel shape',
	heelHeight: 'Heel height',
	platformHeight: 'Platform'
};

/** The snake_case name of a field, for the MCP tools and the form posts. */
export const STYLE_FIELD_KEYS: Record<StyleField, string> = {
	fit: 'fit',
	cut: 'cut',
	rise: 'rise',
	length: 'length',
	inseam: 'inseam',
	silhouette: 'silhouette',
	neckline: 'neckline',
	sleeve: 'sleeve',
	heel: 'heel',
	heelShape: 'heel_shape',
	heelHeight: 'heel_height',
	platformHeight: 'platform_height'
};

export const FIT_NOTES_MAX = 200;

export interface StyleOption {
	value: string;
	label: string;
}

/** Makes options from labels: "Wide leg" → wide_leg. */
const options = (...labels: string[]): StyleOption[] =>
	labels.map((label) => ({
		value: label
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_|_$/g, ''),
		label
	}));

/**
 * The cut of a garment: how it is made to sit on a body. Not how it fits the wearer now.
 */
export const FITS = options('Fitted', 'Regular', 'Relaxed', 'Oversized');
export const CUTS = options(
	'Skinny',
	'Slim',
	'Straight',
	'Tapered',
	'Bootcut',
	'Flare',
	'Wide leg',
	'Barrel',
	'Mom',
	'Boyfriend',
	'Baggy',
	'Jogger'
);
export const RISES = options('Low', 'Mid', 'High', 'Ultra high');
export const LENGTHS = {
	dress: options('Micro', 'Mini', 'Above knee', 'Knee', 'Midi', 'Maxi', 'Floor'),
	top: options('Cropped', 'Regular', 'Longline', 'Tunic'),
	outerwear: options('Cropped', 'Hip', 'Thigh', 'Knee', 'Midi', 'Maxi'),
	pants: options('Capri', 'Cropped', 'Ankle', 'Full'),
	shorts: options('Micro', 'Short', 'Mid-thigh', 'Bermuda')
};
export const SILHOUETTES = {
	dress: options(
		'A-line',
		'Flare',
		'Fit and flare',
		'Bodycon',
		'Sheath',
		'Shift',
		'Wrap',
		'Slip',
		'Babydoll',
		'Empire',
		'Mermaid',
		'Tiered',
		'Bubble'
	),
	skirt: options(
		'A-line',
		'Flare',
		'Pencil',
		'Bodycon',
		'Wrap',
		'Slip',
		'Pleated',
		'Tiered',
		'Mermaid',
		'Bubble'
	),
	top: options('Babydoll', 'Peplum', 'Boxy', 'Wrap', 'Corset')
};
export const NECKLINES = options(
	'Crew',
	'Scoop',
	'V-neck',
	'Square',
	'Sweetheart',
	'Boat',
	'Off-shoulder',
	'One shoulder',
	'Halter',
	'Cowl',
	'Keyhole',
	'High neck',
	'Mock neck',
	'Turtleneck',
	'Collared',
	'Henley',
	'Strapless'
);
export const SLEEVES = options(
	'Sleeveless',
	'Spaghetti strap',
	'Cap',
	'Short',
	'Elbow',
	'Three-quarter',
	'Long'
);
export const HEELS = options('Flat', 'Low', 'Mid', 'High');
export const HEEL_SHAPES = options('Block', 'Stiletto', 'Kitten', 'Wedge', 'Cone');

/** Range and step of each number field, in inches. */
export const NUMBER_RANGES: Record<NumberField, { min: number; max: number; step: number }> = {
	inseam: { min: 1, max: 12, step: 0.5 },
	heelHeight: { min: 0, max: 8, step: 0.1 },
	platformHeight: { min: 0, max: 4, step: 0.1 }
};

/** Merges lists in order, without a value twice. */
function merge(...lists: StyleOption[][]): StyleOption[] {
	const seen = new Set<string>();
	return lists.flat().filter((option) => !seen.has(option.value) && seen.add(option.value));
}

/** Every option of a list field, in all categories. A stored value must be one of these. */
export const ALL_OPTIONS: Record<ListField, StyleOption[]> = {
	fit: FITS,
	cut: CUTS,
	rise: RISES,
	length: merge(LENGTHS.dress, LENGTHS.top, LENGTHS.outerwear, LENGTHS.pants, LENGTHS.shorts),
	silhouette: merge(SILHOUETTES.dress, SILHOUETTES.skirt, SILHOUETTES.top),
	neckline: NECKLINES,
	sleeve: SLEEVES,
	heel: HEELS,
	heelShape: HEEL_SHAPES
};

export function isNumberField(field: StyleField): field is NumberField {
	return (NUMBER_FIELDS as readonly string[]).includes(field);
}

/** One field that a category offers, with the list to show. */
export type StyleSpec =
	| { field: ListField; label: string; kind: 'list'; options: StyleOption[] }
	| { field: NumberField; label: string; kind: 'number'; min: number; max: number; step: number };

const list = (field: ListField, choices: StyleOption[]): StyleSpec => ({
	field,
	label: STYLE_FIELD_LABELS[field],
	kind: 'list',
	options: choices
});
const number = (field: NumberField): StyleSpec => ({
	field,
	label: STYLE_FIELD_LABELS[field],
	kind: 'number',
	...NUMBER_RANGES[field]
});

/** The kind of section, from a word in its name. Case is ignored. */
function sectionKind(section: string): 'shorts' | 'leggings' | 'skirt' | 'dress' | null {
	const text = section.toLowerCase();
	if (/\bshorts?\b/.test(text)) return 'shorts';
	if (/\bleggings?\b/.test(text)) return 'leggings';
	if (/\bskirts?\b/.test(text)) return 'skirt';
	if (/\bdress(es)?\b/.test(text)) return 'dress';
	return null;
}

/**
 * The style fields that a category and section offer, in form order. Fit notes is not in the
 * list: every category has it.
 */
export function styleFieldsFor(category: Category | '', section = ''): StyleSpec[] {
	const kind = sectionKind(section);
	const fit = list('fit', FITS);
	switch (category) {
		case 'tops':
			return [
				fit,
				list('length', LENGTHS.top),
				list('silhouette', SILHOUETTES.top),
				list('neckline', NECKLINES),
				list('sleeve', SLEEVES)
			];
		case 'bottoms':
			if (kind === 'shorts') {
				return [fit, list('rise', RISES), list('length', LENGTHS.shorts), number('inseam')];
			}
			if (kind === 'leggings') return [fit, list('rise', RISES), list('length', LENGTHS.pants)];
			return [fit, list('cut', CUTS), list('rise', RISES), list('length', LENGTHS.pants)];
		case 'dresses_skirts':
			if (kind === 'skirt') {
				return [
					fit,
					list('silhouette', SILHOUETTES.skirt),
					list('length', LENGTHS.dress),
					list('rise', RISES)
				];
			}
			if (kind === 'dress') {
				return [
					fit,
					list('silhouette', SILHOUETTES.dress),
					list('length', LENGTHS.dress),
					list('neckline', NECKLINES),
					list('sleeve', SLEEVES)
				];
			}
			return [
				fit,
				list('silhouette', merge(SILHOUETTES.dress, SILHOUETTES.skirt)),
				list('length', LENGTHS.dress),
				list('neckline', NECKLINES),
				list('sleeve', SLEEVES)
			];
		case 'outerwear':
			return [fit, list('length', LENGTHS.outerwear), list('sleeve', SLEEVES)];
		case 'shoes':
			return [
				list('heel', HEELS),
				list('heelShape', HEEL_SHAPES),
				number('heelHeight'),
				number('platformHeight')
			];
		case 'underwear':
			return [fit];
		case 'sleep_lounge':
			return [
				fit,
				list('length', LENGTHS.top),
				list('neckline', NECKLINES),
				list('sleeve', SLEEVES)
			];
		case 'accessories':
			return [];
		default:
			return [fit];
	}
}

/** The list to offer for a field in a category, or the full list when the category has none. */
export function styleOptions(
	field: ListField,
	category: Category | '',
	section = ''
): StyleOption[] {
	const spec = styleFieldsFor(category, section).find((entry) => entry.field === field);
	return spec?.kind === 'list' ? spec.options : ALL_OPTIONS[field];
}

/** Words that a spelling may add or drop for each field: "straight leg" is the cut straight. */
const SUFFIX_WORDS: Partial<Record<ListField, string[]>> = {
	fit: ['fit', 'fitting'],
	cut: ['leg', 'legged', 'cut', 'fit'],
	rise: ['rise', 'waist', 'waisted'],
	length: ['length'],
	silhouette: ['silhouette', 'dress', 'skirt', 'top', 'style'],
	neckline: ['neck', 'neckline', 'collar'],
	sleeve: ['sleeve', 'sleeves', 'sleeved'],
	heel: ['heel', 'heels', 'heeled'],
	heelShape: ['heel', 'heels']
};

/** Other spellings, after squash. */
const ALIASES: Partial<Record<ListField, Record<string, string>>> = {
	// "tight" was the old key of fitted, "loose" the old key of relaxed. "snug" and "loose" are
	// also sizing values (fit status), how an item fits the user now, not a cut.
	fit: { tight: 'fitted', loose: 'relaxed', oversize: 'oversized' },
	cut: { boot: 'bootcut', flared: 'flare', wide: 'wide_leg' },
	rise: { ultra: 'ultra_high', superhigh: 'ultra_high', extrahigh: 'ultra_high' },
	length: { kneelength: 'knee', aboveknee: 'above_knee', floorlength: 'floor', ankle: 'ankle' },
	silhouette: { aline: 'a_line', fitandflare: 'fit_and_flare', skater: 'fit_and_flare' },
	neckline: {
		round: 'crew',
		crewneck: 'crew',
		turtle: 'turtleneck',
		mock: 'mock_neck',
		bateau: 'boat',
		offtheshoulder: 'off_shoulder',
		oneshoulder: 'one_shoulder',
		collar: 'collared',
		polo: 'collared'
	},
	sleeve: {
		tank: 'sleeveless',
		spaghetti: 'spaghetti_strap',
		threequarters: 'three_quarter',
		'34': 'three_quarter',
		capsleeve: 'cap'
	},
	heel: { none: 'flat', flats: 'flat' }
};

/** Lowercase, `&` as "and", no "the", without the suffix words of the field, no spaces. */
function squash(field: ListField, text: string, dropSuffix = true): string {
	const drop = new Set(['the', 'a', ...(dropSuffix ? (SUFFIX_WORDS[field] ?? []) : [])]);
	const words = text
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/(\d)\s*\/\s*(\d)/g, '$1$2')
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
	const kept = words.filter((word) => !drop.has(word));
	return (kept.length > 0 ? kept : words).join('');
}

export type StyleCheck =
	{ ok: true; value: string | number | null } | { ok: false; message: string };

/** The valid values of a field, for an error message. */
export function validValuesText(field: StyleField, category?: Category | '', section = ''): string {
	if (isNumberField(field)) {
		const range = NUMBER_RANGES[field];
		return `a number of inches from ${range.min} to ${range.max}`;
	}
	const choices = category ? styleOptions(field, category, section) : ALL_OPTIONS[field];
	return choices.map((option) => option.value).join(', ');
}

/** The key of a list value from a key, a label or a near spelling. Null when none matches. */
export function findOption(field: ListField, raw: string): StyleOption | null {
	const all = ALL_OPTIONS[field];
	const exact = all.find((option) => option.value === raw.trim().toLowerCase());
	if (exact) return exact;
	const wanted = squash(field, raw);
	if (wanted === '') return null;
	const alias = ALIASES[field]?.[wanted];
	if (alias) return all.find((option) => option.value === alias) ?? null;
	// "vneck" keeps the suffix word that "V-neck" drops, so compare both ways.
	const whole = squash(field, raw, false);
	return (
		all.find(
			(option) =>
				squash(field, option.label) === wanted ||
				squash(field, option.value) === wanted ||
				squash(field, option.label, false) === whole
		) ?? null
	);
}

/** Reads inches: 5, "5", "5 in", '5"', "5 inches". NaN when it is not a number. */
export function parseInches(raw: string | number): number {
	if (typeof raw === 'number') return raw;
	const match = raw
		.trim()
		.toLowerCase()
		.match(/^(\d+(?:\.\d+)?|\.\d+)\s*(?:in|inch|inches|")?$/);
	return match ? Number(match[1]) : NaN;
}

/**
 * Checks one style value. A list value becomes its key. A number becomes inches, rounded to its
 * step. Null and '' clear the field. `category` only makes the error list shorter.
 */
export function normalizeStyle(
	field: StyleField,
	raw: unknown,
	category?: Category | '',
	section = ''
): StyleCheck {
	if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
		return { ok: true, value: null };
	}
	const label = STYLE_FIELD_LABELS[field];
	if (isNumberField(field)) {
		const range = NUMBER_RANGES[field];
		const value = typeof raw === 'number' || typeof raw === 'string' ? parseInches(raw) : NaN;
		if (!Number.isFinite(value)) {
			return { ok: false, message: `${label}: enter ${validValuesText(field)}` };
		}
		if (value < range.min || value > range.max) {
			return { ok: false, message: `${label}: enter ${validValuesText(field)}` };
		}
		const steps = Math.round(value / range.step);
		const rounded = Math.round(steps * range.step * 100) / 100;
		if (Math.abs(rounded - value) > 1e-6) {
			const unit = range.step === 0.5 ? 'whole or half inches' : 'tenths of an inch';
			return { ok: false, message: `${label}: use ${unit}` };
		}
		return { ok: true, value: rounded };
	}
	if (typeof raw !== 'string') {
		return {
			ok: false,
			message: `${label}: choose one of ${validValuesText(field, category, section)}`
		};
	}
	const option = findOption(field, raw);
	if (!option) {
		return {
			ok: false,
			message: `${label}: choose one of ${validValuesText(field, category, section)}`
		};
	}
	return { ok: true, value: option.value };
}

/** The heel class from the heel height: under 1 in Flat, to 2 Low, to 3.5 Mid, then High. */
export function heelClass(height: number): string {
	if (height < 1) return 'flat';
	if (height <= 2) return 'low';
	if (height <= 3.5) return 'mid';
	return 'high';
}

/** Shows a number of inches without a trailing zero: 2 → "2", 2.5 → "2.5". */
export function formatInches(value: number): string {
	return `${Number(value.toFixed(2))} in`;
}

/** The label of a stored value: wide_leg → "Wide leg", 5 → "5 in". The raw text when unknown. */
export function styleLabel(field: StyleField, value: string | number | null): string | null {
	if (value === null || value === '') return null;
	if (typeof value === 'number') return formatInches(value);
	if (isNumberField(field)) return formatInches(Number(value));
	return ALL_OPTIONS[field].find((option) => option.value === value)?.label ?? value;
}

/** A style value with its label, for the detail rows and the MCP output. */
export interface StyleRow {
	field: StyleField;
	label: string;
	value: string;
}

type Styled = Partial<StyleValues> & { category: Category; section: string };

/**
 * One row for each set field: first in the order of styleFieldsFor, then the fields that the
 * category does not offer (an item that moved).
 */
export function styleRows(item: Styled): StyleRow[] {
	const offered = styleFieldsFor(item.category, item.section).map((spec) => spec.field);
	const order = [...offered, ...STYLE_FIELDS.filter((field) => !offered.includes(field))];
	return order.flatMap((field) => {
		const value = styleLabel(field, item[field] ?? null);
		return value === null ? [] : [{ field, label: STYLE_FIELD_LABELS[field], value }];
	});
}

/** The short line for a card: at most two parts, picked by category. Null when none is set. */
export function styleSummary(item: Styled): string | null {
	const label = (field: StyleField) => styleLabel(field, item[field] ?? null);
	const fit = item.fit && item.fit !== 'regular' ? label('fit') : null;
	let parts: (string | null)[];
	switch (item.category) {
		case 'bottoms': {
			const rise = item.rise ? `${label('rise')} rise` : null;
			const leg =
				sectionKind(item.section) === 'shorts'
					? item.inseam !== null && item.inseam !== undefined
						? `${label('inseam')} inseam`
						: label('length')
					: (label('cut') ?? label('length'));
			parts = [rise, leg, fit];
			break;
		}
		case 'dresses_skirts':
			parts = [label('silhouette'), label('length'), fit];
			break;
		case 'tops':
		case 'sleep_lounge':
			parts = [
				fit,
				label('silhouette') ?? (item.length && item.length !== 'regular' ? label('length') : null),
				label('neckline')
			];
			break;
		case 'outerwear':
			parts = [fit, label('length')];
			break;
		case 'shoes': {
			const shape = item.heelShape ? label('heelShape')!.toLowerCase() : null;
			const height =
				item.heelHeight !== null && item.heelHeight !== undefined ? label('heelHeight') : null;
			if (height) parts = [shape ? `${height} ${shape}` : `${height} heel`];
			else if (item.heel) parts = [shape ? `${label('heel')} ${shape}` : `${label('heel')} heel`];
			else parts = [shape ? `${label('heelShape')} heel` : null];
			break;
		}
		default:
			parts = [fit];
	}
	const kept = parts.filter((part): part is string => part !== null).slice(0, 2);
	return kept.length > 0 ? kept.join(' · ') : null;
}

/** What parseLegacyStyle found in an old fit text. */
export interface LegacyStyle {
	fields: Partial<StyleValues>;
	/** The text that it could not read, or null. */
	notes: string | null;
}

const QUALIFIERS = /^(?:a bit|a little|slightly|kind of|somewhat|very|super)\s+/i;
const INCHES = String.raw`(\d+(?:\.\d+)?)\s*(?:in|inch|inches|")`;

/**
 * Reads the free fit text from before style fields. It takes out only the parts that it is sure
 * of, and only into the fields that the category offers. The rest stays as notes, unchanged.
 */
export function parseLegacyStyle(
	category: Category,
	section: string,
	text: string | null
): LegacyStyle {
	const fields: Partial<StyleValues> = {};
	if (!text || text.trim() === '') return { fields, notes: null };
	const offered = new Set(styleFieldsFor(category, section).map((spec) => spec.field));
	const set = (field: StyleField, value: string | number): boolean => {
		if (!offered.has(field) || fields[field] !== undefined) return false;
		(fields as Record<string, string | number>)[field] = value;
		return true;
	};
	const left: string[] = [];
	for (const raw of text.split(/[,;]/)) {
		const part = raw.trim();
		if (part === '') continue;
		let match: RegExpMatchArray | null;
		if ((match = part.match(new RegExp(`^${INCHES}\\s+inseam$`, 'i')))) {
			if (set('inseam', Number(match[1]))) continue;
		} else if ((match = part.match(new RegExp(`^${INCHES}\\s+platform$`, 'i')))) {
			if (set('platformHeight', Number(match[1]))) continue;
		} else if ((match = part.match(new RegExp(`^${INCHES}\\s+(?:([a-z]+)\\s+)?heels?$`, 'i')))) {
			const shape = match[2] ? findOption('heelShape', match[2]) : null;
			if (!match[2] || shape) {
				if (set('heelHeight', Number(match[1]))) {
					if (shape) set('heelShape', shape.value);
					continue;
				}
			}
		} else {
			const plain = part.replace(QUALIFIERS, '');
			const hits = [...offered]
				.filter((field): field is ListField => !isNumberField(field))
				.flatMap((field) => {
					const option = findOption(field, plain);
					return option ? [{ field, value: option.value }] : [];
				});
			if (hits.length === 1 && set(hits[0].field, hits[0].value)) continue;
		}
		left.push(part);
	}
	if (typeof fields.heelHeight === 'number' && fields.heel === undefined) {
		set('heel', heelClass(fields.heelHeight));
	}
	return { fields, notes: left.length > 0 ? left.join(', ') : null };
}
