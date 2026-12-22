import { describe, expect, it } from 'vitest';
import {
	actionUrl,
	bulkFromForm,
	isSelected,
	keepShown,
	markedText,
	movedText,
	selectedText,
	selectionOf,
	toggleCard
} from './select';

const form = (entries: [string, string][]) => {
	const data = new FormData();
	for (const [key, value] of entries) data.append(key, value);
	return data;
};

describe('selection', () => {
	it('selects every shown variant of a card, and toggles them off together', () => {
		let selection: Set<string> = new Set();
		selection = toggleCard(selection, ['a', 'b']);
		expect([...selection]).toEqual(['a', 'b']);
		expect(isSelected(selection, ['a', 'b'])).toBe(true);
		selection = toggleCard(selection, ['c']);
		selection = toggleCard(selection, ['a', 'b']);
		expect([...selection]).toEqual(['c']);
	});

	it('completes a card that is only part selected', () => {
		const selection = toggleCard(new Set(['a']), ['a', 'b']);
		expect([...selection].sort()).toEqual(['a', 'b']);
	});

	it('makes a selection of ids', () => {
		expect([...selectionOf()]).toEqual([]);
		expect([...selectionOf(['a', 'b', 'a'])]).toEqual(['a', 'b']);
	});

	it('does not change the set it gets', () => {
		const before = new Set(['a']);
		toggleCard(before, ['a']);
		expect([...before]).toEqual(['a']);
	});

	it('says a card with no ids is not selected', () => {
		expect(isSelected(new Set(['a']), [])).toBe(false);
	});

	it('keeps only the ids that the closet shows', () => {
		expect([...keepShown(new Set(['a', 'b', 'c']), ['c', 'a'])]).toEqual(['a', 'c']);
	});
});

describe('bulkFromForm', () => {
	it('reads the ids once each and a location', () => {
		expect(
			bulkFromForm(
				form([
					['id', 'a'],
					['id', 'b'],
					['id', 'a'],
					['locationId', 'loc']
				])
			)
		).toEqual({ ids: ['a', 'b'], patch: { locationId: 'loc' } });
	});

	it('reads a wear state', () => {
		expect(
			bulkFromForm(
				form([
					['id', 'a'],
					['wear', 'dirty']
				])
			)
		).toEqual({ ids: ['a'], patch: { wear: 'dirty' } });
		expect(
			bulkFromForm(
				form([
					['id', 'a'],
					['wear', 'clean']
				])
			)
		).toEqual({ ids: ['a'], patch: { wear: 'clean' } });
	});

	it('refuses a form with no item or no change', () => {
		expect(bulkFromForm(form([['wear', 'dirty']]))).toEqual({ error: 'Select at least one item' });
		expect(
			bulkFromForm(
				form([
					['id', 'a'],
					['wear', 'muddy']
				])
			)
		).toEqual({ error: 'Choose a location, or clean or dirty' });
	});
});

describe('toasts', () => {
	it('says what changed', () => {
		expect(selectedText(3)).toBe('3 selected');
		expect(movedText(3, { name: 'Storage bin' })).toBe('Moved 3 items to Storage bin');
		expect(movedText(1, undefined)).toBe('Moved 1 item');
		expect(markedText(3, 'dirty')).toBe('Marked 3 items dirty');
		expect(markedText(1, 'clean')).toBe('Marked 1 item clean');
	});
});

describe('actionUrl', () => {
	it('keeps the closet state in the form address', () => {
		expect(actionUrl(new URLSearchParams(''), 'bulk')).toBe('?/bulk');
		expect(actionUrl(new URLSearchParams('location=a&wear=dirty'), 'bulk')).toBe(
			'?location=a&wear=dirty&/bulk'
		);
	});
});
