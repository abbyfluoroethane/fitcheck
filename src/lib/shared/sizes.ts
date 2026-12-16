// Size systems: the lists of sizes, the systems that each category offers, and the parse, check,
// display and sort of a size. Client and server.
//
// An item stores three fields: sizeSystem (a key of SIZE_SYSTEMS), size (the value, in the
// spelling of the system's list) and sizeWidth (shoes only). See docs/work-packages/E-sizes.md.

import type { Category } from './types';

export const SIZE_SYSTEMS = [
	'unisex',
	'womens',
	'womens_numeric',
	'womens_plus',
	'womens_plus_numeric',
	'waist',
	'womens_shoe',
	'mens_shoe',
	'bra',
	'one_size',
	'other'
] as const;
export type SizeSystem = (typeof SIZE_SYSTEMS)[number];

export const SIZE_SYSTEM_LABELS: Record<SizeSystem, string> = {
	unisex: 'Unisex',
	womens: "Women's",
	womens_numeric: "Women's numerical",
	womens_plus: "Women's plus",
	womens_plus_numeric: "Women's plus numerical",
	waist: 'Waist and inseam',
	womens_shoe: "Women's shoes (US)",
	mens_shoe: "Men's shoes (US)",
	bra: 'Bra (US)',
	one_size: 'One size',
	other: 'Other'
};

export const SIZE_WIDTHS = ['narrow', 'wide', 'extra_wide'] as const;
export type SizeWidth = (typeof SIZE_WIDTHS)[number];

export const SIZE_WIDTH_LABELS: Record<SizeWidth, string> = {
	narrow: 'Narrow',
	wide: 'Wide',
	extra_wide: 'Extra wide'
};

export const BRA_CUPS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K'] as const;
export const BRA_BAND_MIN = 28;
export const BRA_BAND_MAX = 50;
export const WAIST_MIN = 24;
export const WAIST_MAX = 48;
export const INSEAM_MIN = 26;
export const INSEAM_MAX = 36;
/** The longest size text of the Other system. */
export const OTHER_SIZE_MAX = 40;

const range = (from: number, to: number, step = 1): string[] => {
	const out: string[] = [];
	for (let n = from; n <= to + 1e-9; n += step) out.push(String(n));
	return out;
};

const LETTERS = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'] as const;

/** The values of each system that has a list, smallest first. */
const LISTS: Partial<Record<SizeSystem, readonly string[]>> = {
	unisex: LETTERS,
	womens: LETTERS,
	womens_numeric: ['00', ...range(0, 24, 2)],
	womens_plus: ['1X', '2X', '3X', '4X', '5X'],
	womens_plus_numeric: range(14, 32, 2).map((n) => `${n}W`),
	womens_shoe: range(5, 15, 0.5),
	mens_shoe: range(6, 15, 0.5)
};

/** The waists and inseams of the waist system, for its pickers. */
export const WAISTS = range(WAIST_MIN, WAIST_MAX);
export const INSEAMS = range(INSEAM_MIN, INSEAM_MAX);

export interface SizeFields {
	sizeSystem: SizeSystem | null;
	size: string | null;
	sizeWidth: SizeWidth | null;
}

export const NO_SIZE: SizeFields = { sizeSystem: null, size: null, sizeWidth: null };

export function isSizeSystem(value: unknown): value is SizeSystem {
	return typeof value === 'string' && (SIZE_SYSTEMS as readonly string[]).includes(value);
}

export function isSizeWidth(value: unknown): value is SizeWidth {
	return typeof value === 'string' && (SIZE_WIDTHS as readonly string[]).includes(value);
}

/** True for the systems that have a width. */
export const hasWidth = (system: SizeSystem | null) =>
	system === 'womens_shoe' || system === 'mens_shoe';

/**
 * The values of a system, smallest first, for a picker. Empty for the systems with no plain list:
 * waist and bra have two parts (WAISTS, INSEAMS, BRA_CUPS), one_size has no value and other is
 * free text.
 */
export function sizeValues(system: SizeSystem): readonly string[] {
	return LISTS[system] ?? [];
}

const LETTER_TOPS: SizeSystem[] = [
	'unisex',
	'womens',
	'womens_numeric',
	'womens_plus',
	'womens_plus_numeric'
];

/** The systems that each category offers, the default first. `other` comes last everywhere. */
const CATEGORY_SYSTEMS: Record<Category, SizeSystem[]> = {
	tops: LETTER_TOPS,
	outerwear: LETTER_TOPS,
	dresses_skirts: ['womens_numeric', 'womens', 'womens_plus_numeric', 'womens_plus'],
	bottoms: ['womens_numeric', 'womens', 'womens_plus_numeric', 'womens_plus', 'unisex', 'waist'],
	shoes: ['womens_shoe', 'mens_shoe'],
	underwear: ['womens', 'unisex', 'womens_plus', 'bra'],
	sleep_lounge: ['unisex', 'womens', 'womens_plus'],
	accessories: ['one_size', 'unisex', 'womens']
};

const BRA_SECTION = /\bbras?\b|bralette/i;

/** The systems to offer for a category and section, the default first and `other` last. */
export function sizeSystemsFor(category: Category | '', section = ''): SizeSystem[] {
	if (category === '') return [...SIZE_SYSTEMS];
	let list = [...CATEGORY_SYSTEMS[category]];
	if (category === 'underwear' && BRA_SECTION.test(section)) {
		list = ['bra', ...list.filter((system) => system !== 'bra')];
	}
	return [...list, 'other'];
}

/** The system a new item of the category and section starts on. */
export const defaultSizeSystem = (category: Category | '', section = ''): SizeSystem =>
	sizeSystemsFor(category, section)[0];

// ---- parse ----

export type SizeCheck = { ok: true; size: string | null } | { ok: false; message: string };

const fail = (message: string): SizeCheck => ({ ok: false, message });
const pass = (size: string | null): SizeCheck => ({ ok: true, size });

/** Lowercase, with the words that name a gender or "size" taken off the front. */
function clean(raw: string): string {
	let text = raw.trim().toLowerCase().replace(/[’`]/g, "'");
	for (;;) {
		const next = text.replace(
			/^(women'?s|womens|ladies|men'?s|mens|unisex|size|sz|us)\b\.?\s*/,
			''
		);
		if (next === text) return text.trim();
		text = next;
	}
}

const LETTER_ALIASES: Record<string, (typeof LETTERS)[number]> = {
	xs: 'XS',
	xsmall: 'XS',
	extrasmall: 'XS',
	s: 'S',
	sm: 'S',
	small: 'S',
	m: 'M',
	med: 'M',
	medium: 'M',
	l: 'L',
	lg: 'L',
	large: 'L',
	xl: 'XL',
	xlarge: 'XL',
	extralarge: 'XL',
	'1xl': 'XL',
	xxl: '2XL',
	'2xl': '2XL',
	'2x': '2XL',
	xxlarge: '2XL',
	xxxl: '3XL',
	'3xl': '3XL',
	'3x': '3XL',
	xxxxl: '4XL',
	'4xl': '4XL',
	'4x': '4XL'
};

function parseLetter(text: string): string | null {
	return LETTER_ALIASES[text.replace(/[\s.-]/g, '')] ?? null;
}

/** "13", "13.5", "13 1/2", "13½" to a number. */
function parseShoeNumber(text: string): number | null {
	const match = /^(\d{1,2})(?:(?:\.(\d+))|(?:\s*(?:1\/2|½)))?$/.exec(text.replace(/\s+/g, ' '));
	if (!match) return null;
	if (match[2] !== undefined) return Number(`${match[1]}.${match[2]}`);
	return Number(match[1]) + (/1\/2|½/.test(text) ? 0.5 : 0);
}

const listMessage = (system: SizeSystem) =>
	`Choose a ${SIZE_SYSTEM_LABELS[system]} size: ${sizeValues(system).join(', ')}`;

function inList(system: SizeSystem, value: string | null): SizeCheck {
	const list = sizeValues(system);
	const found = value === null ? undefined : list.find((entry) => entry === value);
	return found ? pass(found) : fail(listMessage(system));
}

/**
 * Checks a size against a system and gives it in the spelling of the system's list. It takes the
 * usual spellings: "xxl" is 2XL, "13.0" is 13, "38 dd" is 38DD, "22 plus" is 22W.
 */
export function normalizeSize(system: SizeSystem, raw: string | null | undefined): SizeCheck {
	const input = (raw ?? '').trim();
	if (system === 'one_size') return pass(null);
	if (system === 'other') {
		if (input === '') return fail('Type the size');
		if (input.length > OTHER_SIZE_MAX) return fail(`At most ${OTHER_SIZE_MAX} characters`);
		return pass(input);
	}
	if (input === '') return fail('Choose a size');
	const text = clean(input);
	switch (system) {
		case 'unisex':
			return inList(system, parseLetter(text));
		case 'womens':
			return inList(system, parseLetter(text.replace(/^w\s+/, '')));
		case 'womens_numeric': {
			const value = text.replace(/^w\s*/, '');
			return inList(
				system,
				/^\d{1,2}$/.test(value) && value !== '00' ? String(Number(value)) : value
			);
		}
		case 'womens_plus': {
			const match = /^([1-5])\s*x(?:l)?$/.exec(text);
			return inList(system, match ? `${match[1]}X` : null);
		}
		case 'womens_plus_numeric': {
			const match = /^(\d{2})\s*(?:w|p|plus)?$/.exec(text);
			return inList(system, match ? `${Number(match[1])}W` : null);
		}
		case 'womens_shoe':
		case 'mens_shoe': {
			const number = parseShoeNumber(
				text.replace(system === 'womens_shoe' ? /^w\s*/ : /^m\s*/, '')
			);
			return inList(system, number === null ? null : String(number));
		}
		case 'waist':
			return normalizeWaist(text);
		case 'bra':
			return normalizeBra(text);
	}
}

function normalizeWaist(text: string): SizeCheck {
	const numbers = text
		.replace(/waist|inseam/g, ' ')
		.split(/[^0-9]+/)
		.filter((part) => part !== '');
	const valid = /^[\swlx×/,0-9]*$/.test(text.replace(/waist|inseam/g, ''));
	if (!valid || numbers.length < 1 || numbers.length > 2) {
		return fail(
			`Give the waist, ${WAIST_MIN} to ${WAIST_MAX}, and the inseam if you like, ${INSEAM_MIN} to ${INSEAM_MAX}`
		);
	}
	const [waist, inseam] = numbers.map(Number);
	if (waist < WAIST_MIN || waist > WAIST_MAX) {
		return fail(`The waist must be ${WAIST_MIN} to ${WAIST_MAX}`);
	}
	if (inseam !== undefined && (inseam < INSEAM_MIN || inseam > INSEAM_MAX)) {
		return fail(`The inseam must be ${INSEAM_MIN} to ${INSEAM_MAX}`);
	}
	return pass(inseam === undefined ? String(waist) : `${waist}x${inseam}`);
}

/** Checks a bra band: a whole number, BRA_BAND_MIN to BRA_BAND_MAX. Gives an error or null. */
export function braBandError(band: string): string | null {
	const text = band.trim();
	if (text === '') return 'Enter the band';
	if (!/^\d{2}$/.test(text)) return `Enter a band of ${BRA_BAND_MIN} to ${BRA_BAND_MAX}`;
	const value = Number(text);
	if (value < BRA_BAND_MIN || value > BRA_BAND_MAX) {
		return `Enter a band of ${BRA_BAND_MIN} to ${BRA_BAND_MAX}`;
	}
	return null;
}

function normalizeBra(text: string): SizeCheck {
	const match = /^(\d+)\s*([a-z]+)$/.exec(text.replace(/\s+/g, ' '));
	if (!match) return fail(`Give the band and the cup, for example 38DD`);
	const bandError = braBandError(match[1]);
	if (bandError) return fail(bandError);
	let cup = match[2].toUpperCase();
	if (cup === 'F') cup = 'DDD';
	if (!(BRA_CUPS as readonly string[]).includes(cup)) {
		return fail(`Choose a cup: ${BRA_CUPS.join(', ')}`);
	}
	return pass(`${match[1]}${cup}`);
}

/** Splits a bra size into its band and cup, for the picker. */
export function splitBra(size: string | null): { band: string; cup: string } {
	const match = /^(\d+)([A-Z]+)$/.exec(size ?? '');
	return match ? { band: match[1], cup: match[2] } : { band: '', cup: '' };
}

/** Splits a waist size into its waist and inseam, for the picker. */
export function splitWaist(size: string | null): { waist: string; inseam: string } {
	const match = /^(\d+)(?:x(\d+))?$/.exec(size ?? '');
	return match ? { waist: match[1], inseam: match[2] ?? '' } : { waist: '', inseam: '' };
}

// ---- write ----

/** The size fields of a write. Absent fields do not change, null clears. */
export interface SizeInput {
	sizeSystem?: SizeSystem | null;
	size?: string | null;
	sizeWidth?: SizeWidth | null;
}

export interface SizeIssue {
	path: 'sizeSystem' | 'size' | 'sizeWidth';
	message: string;
}

export type SizeResolution = { ok: true; fields: SizeFields } | { ok: false; issues: SizeIssue[] };

/**
 * The size fields to store after a write. `current` is the stored size of the item, or null for a
 * new item. A size with no system is read with parseLegacySize, so a client that sends only
 * `size: "XL"` still works.
 */
export function resolveSize(
	category: Category,
	section: string,
	input: SizeInput,
	current: SizeFields | null = null
): SizeResolution {
	const before: SizeFields = current
		? { sizeSystem: current.sizeSystem, size: current.size, sizeWidth: current.sizeWidth }
		: NO_SIZE;
	const touched =
		input.sizeSystem !== undefined || input.size !== undefined || input.sizeWidth !== undefined;
	if (!touched) return { ok: true, fields: before };

	let system: SizeSystem | null;
	let size: string | null;
	if (input.sizeSystem === undefined) {
		if (input.size === undefined) {
			system = before.sizeSystem;
			size = before.size;
		} else if (input.size === null || input.size.trim() === '') {
			return { ok: true, fields: NO_SIZE };
		} else if (before.sizeSystem === null || before.sizeSystem === 'other') {
			const parsed = parseLegacySize(category, section, input.size);
			const width = input.sizeWidth !== undefined ? input.sizeWidth : parsed.sizeWidth;
			return checkWidth(parsed.sizeSystem, parsed.size, width);
		} else {
			system = before.sizeSystem;
			size = input.size;
		}
	} else if (input.sizeSystem === null) {
		return { ok: true, fields: NO_SIZE };
	} else {
		system = input.sizeSystem;
		size =
			input.size !== undefined ? input.size : system === before.sizeSystem ? before.size : null;
	}
	if (system === null) {
		if (input.sizeWidth) {
			return { ok: false, issues: [{ path: 'sizeWidth', message: 'Choose a size first' }] };
		}
		return { ok: true, fields: NO_SIZE };
	}
	const check = normalizeSize(system, size);
	if (!check.ok) return { ok: false, issues: [{ path: 'size', message: check.message }] };
	const width =
		input.sizeWidth !== undefined
			? input.sizeWidth
			: hasWidth(system) && hasWidth(before.sizeSystem)
				? before.sizeWidth
				: null;
	return checkWidth(system, check.size, width);
}

function checkWidth(
	system: SizeSystem | null,
	size: string | null,
	width: SizeWidth | null
): SizeResolution {
	if (width !== null && !hasWidth(system)) {
		return { ok: false, issues: [{ path: 'sizeWidth', message: 'Only shoes have a width' }] };
	}
	return { ok: true, fields: { sizeSystem: system, size, sizeWidth: width } };
}

// ---- legacy text ----

const ONE_SIZE = /^(one size( fits (all|most))?|os|o\/s|osfa|osfm)$/i;

/**
 * Reads a size that was typed as free text: the sizes from before size systems, the markdown
 * import, and a client that sends no system. Text that it cannot read becomes `other`, unchanged.
 */
export function parseLegacySize(
	category: Category,
	section: string,
	raw: string | null
): SizeFields {
	const text = (raw ?? '').trim();
	if (text === '') return NO_SIZE;
	const lower = text.toLowerCase().replace(/[’`]/g, "'");
	const other: SizeFields = {
		sizeSystem: 'other',
		size: text.slice(0, OTHER_SIZE_MAX),
		sizeWidth: null
	};
	const tryIn = (system: SizeSystem, value: string, width: SizeWidth | null = null) => {
		const check = normalizeSize(system, value);
		return check.ok ? { sizeSystem: system, size: check.size, sizeWidth: width } : null;
	};

	if (ONE_SIZE.test(lower)) return { sizeSystem: 'one_size', size: null, sizeWidth: null };

	const men = /\bmen'?s?\b|\bmens\b/.test(lower);
	if (category === 'shoes') {
		const width: SizeWidth | null = /extra[\s-]*wide|\bxw\b|\bww\b/.test(lower)
			? 'extra_wide'
			: /\bwide\b|[\d\s]w$/.test(lower.replace(/^w\s/, ''))
				? 'wide'
				: /\bnarrow\b/.test(lower)
					? 'narrow'
					: null;
		const bare = lower.replace(/,?\s*(extra[\s-]*wide|wide|narrow|xw|ww|w)$/, '').trim();
		return tryIn(men ? 'mens_shoe' : 'womens_shoe', bare, width) ?? other;
	}

	const cleaned = clean(lower);
	if (
		/^\d{2}\s*[a-k]{1,3}$/.test(cleaned) &&
		(category === 'underwear' || BRA_SECTION.test(section))
	) {
		return tryIn('bra', cleaned) ?? other;
	}
	if (/plus|\b\d{2}\s*w$/.test(cleaned)) {
		return tryIn('womens_plus_numeric', cleaned.replace(/plus/, '').trim()) ?? other;
	}
	if (/^[1-5]\s*x$/.test(cleaned)) return tryIn('womens_plus', cleaned) ?? other;
	const letter = parseLetter(cleaned);
	if (letter) {
		const women = /women|ladies|^w\s/.test(lower);
		return { sizeSystem: women ? 'womens' : 'unisex', size: letter, sizeWidth: null };
	}
	if (category === 'bottoms' && /^\d{2}\s*[x×/]\s*\d{2}$/.test(cleaned)) {
		return tryIn('waist', cleaned) ?? other;
	}
	if (/^\d{1,2}$/.test(cleaned)) {
		if (men && category === 'bottoms') return tryIn('waist', cleaned) ?? other;
		return tryIn('womens_numeric', cleaned) ?? other;
	}
	return other;
}

// ---- display ----

const WOMENS_PREFIX: Partial<Record<SizeSystem, string>> = {
	womens: 'W ',
	womens_numeric: 'W ',
	womens_shoe: 'W ',
	mens_shoe: 'M '
};

const LONG_PREFIX: Partial<Record<SizeSystem, string>> = {
	unisex: 'Unisex ',
	womens: "Women's ",
	womens_numeric: "Women's ",
	womens_plus: "Women's plus ",
	womens_plus_numeric: "Women's plus ",
	womens_shoe: "Women's ",
	mens_shoe: "Men's ",
	bra: 'Bra '
};

/**
 * The size as text. `short` for tight places (cards, chips): "W 22", "W 13 Wide", "38DD".
 * `long` for the detail view, tables and Claude: "Women's 22", "Women's 13, wide", "Bra 38DD".
 * Null when the item has no size.
 */
export function formatSize(fields: SizeFields, form: 'short' | 'long' = 'short'): string | null {
	const { sizeSystem: system, size, sizeWidth: width } = fields;
	if (system === null) return size || null;
	if (system === 'one_size') return 'One size';
	if (!size) return null;
	if (system === 'other') return size;
	if (system === 'waist') {
		const { waist, inseam } = splitWaist(size);
		if (form === 'long') return inseam ? `Waist ${waist}, inseam ${inseam}` : `Waist ${waist}`;
		return inseam ? `${waist}×${inseam}` : `${waist} waist`;
	}
	const widthText = width ? SIZE_WIDTH_LABELS[width] : null;
	if (form === 'long') {
		const text = `${LONG_PREFIX[system] ?? ''}${size}`;
		return widthText ? `${text}, ${widthText.toLowerCase()}` : text;
	}
	const text = `${WOMENS_PREFIX[system] ?? ''}${size}`;
	return widthText ? `${text} ${widthText}` : text;
}

// ---- sort ----

/** A sort key: the system's place, then the value's place in its list. */
function rankOf(fields: SizeFields): [number, number] {
	const { sizeSystem: system, size } = fields;
	if (system === null) return [size ? SIZE_SYSTEMS.length : SIZE_SYSTEMS.length + 1, 0];
	const systemRank = SIZE_SYSTEMS.indexOf(system);
	if (system === 'waist') {
		const { waist, inseam } = splitWaist(size);
		return [systemRank, Number(waist) * 100 + Number(inseam || 0)];
	}
	if (system === 'bra') {
		const { band, cup } = splitBra(size);
		return [systemRank, Number(band) * 100 + (BRA_CUPS as readonly string[]).indexOf(cup)];
	}
	const index = sizeValues(system).indexOf(size ?? '');
	return [systemRank, index];
}

/** Compares two sizes: by system, then small to large. Other and free text go A to Z. No size is last. */
export function compareSizes(a: SizeFields, b: SizeFields): number {
	const [sa, va] = rankOf(a);
	const [sb, vb] = rankOf(b);
	return (
		sa - sb || va - vb || (a.size ?? '').localeCompare(b.size ?? '', undefined, { numeric: true })
	);
}

/**
 * The stored values (lowercase) that a size filter matches: the text itself, and its spelling in
 * each system that can read it, or in `system` alone. So "xxl" finds 2XL, and "XL" with no system
 * finds Unisex XL and Women's XL.
 */
export function sizeFilterValues(text: string, system?: SizeSystem): string[] {
	const values = new Set([text.trim().toLowerCase()]);
	for (const each of system ? [system] : SIZE_SYSTEMS) {
		if (each === 'other' || each === 'one_size') continue;
		const check = normalizeSize(each, text);
		if (check.ok && check.size) values.add(check.size.toLowerCase());
	}
	return [...values];
}
