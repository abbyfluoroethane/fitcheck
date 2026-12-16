// Plain logic of the item screen: the read view, the photo pick, the tag hints and the combobox.
// Client and server. No Svelte here, so the tests run in Node.

import { formatSize } from '../../shared/sizes';
import { styleRows, styleSummary } from '../../shared/styles';
import { colorLabel } from '../../shared/colors';
import { quantityText } from '../../shared/units';
import { parseTags } from '../../item-form/form';
import { type Item, type Photo, type TagCount } from '../../shared/types';

/** Below sm:, a card of the item screen is flat: no ring, no fill, no padding. */
export const FLAT_ON_PHONE =
	'max-sm:gap-3 max-sm:bg-transparent max-sm:py-0 max-sm:ring-0 max-sm:[--card-spacing:0px]';

/** One row of the read view. Only set fields get a row. */
export interface Fact {
	/** A stable key: 'color', 'size', 'fit', 'tags', 'notes', … */
	key: string;
	label: string;
	value: string;
	/** For a color row: the stored color, so the view can show its swatch. */
	color?: string;
}

/** A labelled group of facts, like "Size and fit". */
export interface FactGroup {
	label: string;
	facts: Fact[];
}

/** The read view: the groups with rows, and the fields that have no value yet. */
export interface ItemFactView {
	groups: FactGroup[];
	/** Lower-case labels of the fields that are not set, like ["brand", "model"]. */
	notSet: string[];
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
 * The facts of the read view, in labelled groups. Category and section are in the title, so they
 * are not here. A field with no value gets no row: it goes in `notSet`. Style fields show only
 * when set and never count as not set, so a shirt does not ask for an inseam.
 */
export function itemFacts(item: Item): ItemFactView {
	const notSet: string[] = [];
	const row = (key: string, label: string, value: string | null | undefined, extra = {}) => {
		if (value) return [{ key, label, value, ...extra }];
		notSet.push(label.toLowerCase());
		return [];
	};
	const sizeFit: Fact[] = [
		...row('size', 'Size', formatSize(item, 'long')),
		...styleRows(item).map((style) => ({
			key: style.field,
			label: style.label,
			value: style.value
		})),
		...(item.fitNotes ? [{ key: 'fitNotes', label: 'Fit notes', value: item.fitNotes }] : [])
	];
	const quantity = quantityText(item.quantity, item.unit);
	const about: Fact[] = [
		...row('color', 'Color', item.color ? colorLabel(item.color) : '', { color: item.color }),
		...(item.colorSecondary
			? [
					{
						key: 'colorSecondary',
						label: 'Second color',
						value: colorLabel(item.colorSecondary),
						color: item.colorSecondary
					}
				]
			: []),
		...row('brand', 'Brand', item.brand),
		...row('model', 'Model', item.model),
		...(quantity ? [{ key: 'quantity', label: 'Quantity', value: quantity }] : []),
		...row('acquiredOn', 'Acquired on', item.acquiredOn ? formatDate(item.acquiredOn) : ''),
		...row('tags', 'Tags', item.tags.join(', ')),
		...row('notes', 'Notes', item.notes.trim())
	];
	const groups = [
		{ label: 'Size and fit', facts: sizeFit },
		{ label: 'About', facts: about }
	].filter((group) => group.facts.length > 0);
	return { groups, notSet };
}

/** The short line under the title: size and style summary, like "Women's XL · Oversized". */
export function itemSummary(item: Item): string[] {
	return [formatSize(item, 'long'), styleSummary(item)].filter(
		(part): part is string => part !== null && part !== ''
	);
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
