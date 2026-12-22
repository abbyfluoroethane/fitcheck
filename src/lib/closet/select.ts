// Select mode of the closet and of the laundry screen: which items are selected, the form that
// the action bar posts, and the toasts after a bulk change. A card stands for the variants that
// the screen shows, so a card selects those variant ids, not the hidden variants of its group.
// Client and server.

import type { Location } from '../shared/locations';
import { MAX_BULK_IDS, type BulkUpdate } from '../shared/types';
import { findWear, type Wear } from '../shared/wear';
import { itemCount } from './filters';

/** The selected item ids. A new set on each change, so a $state rune sees it. */
export type Selection = ReadonlySet<string>;

/** A selection of the given ids. With no ids: an empty selection. */
export const selectionOf = (ids: readonly string[] = []): Set<string> => new Set(ids);

/** True when every id of a card is selected. False for a card with no ids. */
export function isSelected(selection: Selection, ids: readonly string[]): boolean {
	return ids.length > 0 && ids.every((id) => selection.has(id));
}

/** Toggles a card: selects all its ids, or, when all are selected, removes them. */
export function toggleCard(selection: Selection, ids: readonly string[]): Set<string> {
	const next = new Set(selection);
	if (isSelected(selection, ids)) for (const id of ids) next.delete(id);
	else for (const id of ids) next.add(id);
	return next;
}

/** Keeps only the ids that the closet still shows, for example after a filter change. */
export function keepShown(selection: Selection, shown: readonly string[]): Set<string> {
	const visible = new Set(shown);
	return new Set([...selection].filter((id) => visible.has(id)));
}

/** "3 selected". */
export const selectedText = (count: number) => `${count} selected`;

/** The form of the bulk action: the ids and one change. */
export interface BulkForm {
	ids: string[];
	patch: BulkUpdate;
}

/**
 * Reads the bulk action form: one `id` per item, and `locationId` or `wear`. Gives an error text
 * when the form has no item or no change.
 */
export function bulkFromForm(data: FormData): BulkForm | { error: string } {
	const ids = [
		...new Set(
			data
				.getAll('id')
				.filter((value): value is string => typeof value === 'string')
				.map((value) => value.trim())
				.filter(Boolean)
		)
	];
	if (ids.length === 0) return { error: 'Select at least one item' };
	if (ids.length > MAX_BULK_IDS) return { error: `Select at most ${MAX_BULK_IDS} items` };
	const locationId = data.get('locationId');
	const wear = data.get('wear');
	if (typeof locationId === 'string' && locationId) return { ids, patch: { locationId } };
	const state = typeof wear === 'string' ? findWear(wear) : undefined;
	if (state) return { ids, patch: { wear: state } };
	return { error: 'Choose a location, or clean or dirty' };
}

/** The toast after a move: "Moved 3 items to Storage bin". */
export function movedText(count: number, location: Pick<Location, 'name'> | undefined): string {
	return location ? `Moved ${itemCount(count)} to ${location.name}` : `Moved ${itemCount(count)}`;
}

/** The toast after a wear change: "Marked 3 items dirty". The laundry screen uses it too. */
export const markedText = (count: number, wear: Wear) => `Marked ${itemCount(count)} ${wear}`;

/**
 * The address of a closet form action that keeps the closet state: "?location=a&/bulk". A plain
 * "?/bulk" would drop the filters, and the closet would reload with none.
 */
export function actionUrl(params: { toString(): string }, action: string): string {
	const query = params.toString();
	return `?${query ? `${query}&` : ''}/${action}`;
}
