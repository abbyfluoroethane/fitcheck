// Variants in the closet grid: the items of one variant group show as one card.

import type { Item } from '../shared/types';

export interface VariantCard {
	/** The item that the card shows and links to: the first variant with a photo, else the first. */
	item: Item;
	/** All variants of the group in the list, in list order. One entry for an item that is alone. */
	variants: Item[];
}

/** Collapses the items of each variant group into one card. Keeps the order of first appearance. */
export function collapseVariants(items: readonly Item[]): VariantCard[] {
	const byGroup = new Map<string, Item[]>();
	for (const item of items) {
		const list = byGroup.get(item.groupId);
		if (list) list.push(item);
		else byGroup.set(item.groupId, [item]);
	}
	return [...byGroup.values()].map((variants) => ({
		item: variants.find((entry) => entry.primaryPhotoId !== null) ?? variants[0],
		variants
	}));
}

/** The different values, in first order, without empty ones. */
export function distinctInOrder(values: readonly (string | null)[]): string[] {
	return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

/** Letter sizes from small to large. 2XL is the same as XXL. */
const LETTER_SIZES = ['xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl', '4xl', '5xl', '6xl'];

function sizeRank(size: string): number {
	const key = size.trim().toLowerCase().replace(/^2xl$/, 'xxl').replace(/^3xl$/, 'xxxl');
	return LETTER_SIZES.indexOf(key);
}

/** Sizes from small to large: letter sizes in their order, others A to Z with numbers in order. */
export function sortSizes(sizes: readonly string[]): string[] {
	return [...sizes].sort((a, b) => {
		const ra = sizeRank(a);
		const rb = sizeRank(b);
		if (ra !== -1 && rb !== -1) return ra - rb;
		if (ra !== -1) return -1;
		if (rb !== -1) return 1;
		return a.localeCompare(b, undefined, { numeric: true });
	});
}
