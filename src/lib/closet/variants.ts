// Variants in the closet grid: the items of one variant group show as one card.

import { compareSizes, formatSize } from '../shared/sizes';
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

/** The short labels of the different sizes of the variants, small to large. */
export function sizeLabels(variants: readonly Item[]): string[] {
	const sorted = [...variants].sort(compareSizes);
	return distinctInOrder(sorted.map((entry) => formatSize(entry, 'short')));
}
