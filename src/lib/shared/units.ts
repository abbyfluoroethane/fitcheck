// Units of measure for an item's quantity. Client and server.

import type { Category } from './types';

export const UNITS = ['each', 'pair', 'set', 'pack'] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABELS: Record<Unit, string> = {
	each: 'Each',
	pair: 'Pair',
	set: 'Set',
	pack: 'Pack'
};

export const MAX_QUANTITY = 999;

export function isUnit(value: unknown): value is Unit {
	return typeof value === 'string' && (UNITS as readonly string[]).includes(value);
}

/** Things that come in twos. */
const PAIR_SECTION = /sock|tights|hosiery|glove|mitten|earring/i;

/** The unit an item gets when none is given: pair for shoes and paired sections, else each. */
export function defaultUnit(category: Category | '', section: string): Unit {
	if (category === 'shoes') return 'pair';
	return PAIR_SECTION.test(section) ? 'pair' : 'each';
}

/**
 * The quantity in words: "3 pairs", "1 set". "each" shows the bare number. Null for 1 each, the
 * plain case, which needs no words.
 */
export function quantityText(quantity: number, unit: string): string | null {
	if (!isUnit(unit) || unit === 'each') return quantity === 1 ? null : String(quantity);
	return `${quantity} ${unit}${quantity === 1 ? '' : 's'}`;
}
