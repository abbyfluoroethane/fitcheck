// Variants in the closet grid: the items of one variant group show as one card.

import { compareSizes, formatSize } from '../shared/sizes';
import type { Location } from '../shared/locations';
import type { Item } from '../shared/types';
import { WEAR_SHORT_LABELS, type Wear } from '../shared/wear';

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

/** The wear badge of a card: the state and its text. */
export interface WearSummary {
	wear: Exclude<Wear, 'clean'>;
	label: string;
}

/**
 * The wear badge of a card, or null when every variant is clean. Dirty wins over worn. When every
 * variant has the state, the label is the state ("Dirty"). Else it counts them ("2 dirty").
 */
export function wearSummary(variants: readonly Pick<Item, 'wear'>[]): WearSummary | null {
	for (const wear of ['dirty', 'worn'] as const) {
		const count = variants.filter((entry) => entry.wear === wear).length;
		if (count === 0) continue;
		const label = count === variants.length ? WEAR_SHORT_LABELS[wear] : `${count} ${wear}`;
		return { wear, label };
	}
	return null;
}

/**
 * The location line of a card: the name of the one location of the variants, or "2 locations"
 * when they are in more than one. Null when no variant has a known location.
 */
export function locationSummary(
	variants: readonly Pick<Item, 'locationId'>[],
	locations: readonly Pick<Location, 'id' | 'name'>[]
): string | null {
	const ids = distinctInOrder(variants.map((entry) => entry.locationId));
	if (ids.length > 1) return `${ids.length} locations`;
	return locations.find((entry) => entry.id === ids[0])?.name ?? null;
}
