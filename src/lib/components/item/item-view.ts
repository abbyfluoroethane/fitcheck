// Plain logic of the item screen: the read view, the photo pick, the tag hints and the combobox.
// Client and server. No Svelte here, so the tests run in Node.

import { formatSize } from '../../shared/sizes';
import { styleRows } from '../../shared/styles';
import { colorLabel } from '../../shared/colors';
import { quantityText } from '../../shared/units';
import { parseTags } from '../../item-form/form';
import { CATEGORY_LABELS, type Item, type Photo, type TagCount } from '../../shared/types';

/** One row of the read view. An empty value shows as "Not set". */
export interface Fact {
	label: string;
	value: string;
}

/** Turns YYYY-MM-DD into a short date, like "Mar 4, 2024". Gives the input back when it is not a date. */
export function formatDate(value: string): string {
	const date = new Date(`${value}T00:00:00Z`);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime())) return value;
	return date.toLocaleDateString('en-US', {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/**
 * The facts of the read view, in display order. Tags and notes have their own place. Style
 * fields and fit notes show only when set, so a shirt does not list "Inseam: Not set".
 */
export function itemFacts(item: Item): Fact[] {
	return [
		{ label: 'Category', value: CATEGORY_LABELS[item.category] },
		{ label: 'Section', value: item.section },
		{ label: 'Brand', value: item.brand ?? '' },
		{ label: 'Model', value: item.model ?? '' },
		{ label: 'Color', value: colorLabel(item.color) },
		{ label: 'Second color', value: colorLabel(item.colorSecondary ?? '') },
		{ label: 'Size', value: formatSize(item, 'long') ?? '' },
		...styleRows(item).map((row) => ({ label: row.label, value: row.value })),
		...(item.fitNotes ? [{ label: 'Fit notes', value: item.fitNotes }] : []),
		{ label: 'Quantity', value: quantityText(item.quantity, item.unit) ?? '1' },
		{ label: 'Acquired on', value: item.acquiredOn ? formatDate(item.acquiredOn) : '' }
	];
}

/** The photo to show large: the chosen one when it still exists, else the first (primary) photo. */
export function shownPhoto(photos: readonly Photo[], chosenId: string | null): Photo | null {
	return photos.find((photo) => photo.id === chosenId) ?? photos[0] ?? null;
}

/** Tags in use that the text does not have yet, most used first. */
export function tagHints(inUse: readonly TagCount[], text: string, limit = 12): string[] {
	const have = new Set(parseTags(text).map((tag) => tag.toLowerCase()));
	return [...inUse]
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
		.map((tag) => tag.name)
		.filter((name) => !have.has(name.toLowerCase()))
		.slice(0, limit);
}

/** Adds a tag to the comma text. Does nothing when the text has it. */
export function addTag(text: string, tag: string): string {
	const tags = parseTags(text);
	if (tags.some((name) => name.toLowerCase() === tag.toLowerCase())) return text;
	return [...tags, tag].join(', ');
}

/** The typed text of a combobox, when it is new: not blank and not one of the options. */
export function newOption(options: readonly string[], search: string): string | null {
	const text = search.trim();
	if (text === '') return null;
	const wanted = text.toLowerCase();
	return options.some((option) => option.toLowerCase() === wanted) ? null : text;
}
