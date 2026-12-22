import { describe, expect, it } from 'vitest';
import type { Item, Photo } from '../../shared/types';
import { NO_STYLE } from '../../shared/styles';
import {
	addTag,
	formatDate,
	itemFacts,
	itemSummary,
	newOption,
	shownPhoto,
	tagHints
} from './item-view';

const item: Item = {
	id: '01',
	groupId: '01',
	category: 'tops',
	section: 'T-shirts',
	name: 'White tee',
	brand: null,
	model: null,
	color: 'white',
	colorSecondary: null,
	sizeSystem: 'womens',
	size: 'M',
	sizeWidth: null,
	...NO_STYLE,
	fitNotes: null,
	fitStatus: null,
	fitStatusSource: null,
	locationId: 'L1',
	wear: 'clean',
	lastWornAt: null,
	quantity: 1,
	unit: 'each',
	status: 'ok',
	notes: '',
	acquiredOn: '2024-03-04',
	archivedAt: null,
	createdAt: '2024-03-04T00:00:00Z',
	updatedAt: '2024-03-04T00:00:00Z',
	tags: [],
	primaryPhotoId: null
};

const photo = (id: string, isPrimary = false): Photo => ({
	id,
	itemId: '01',
	isPrimary,
	hasCutout: false,
	createdAt: '2024-03-04T00:00:00Z'
});

describe('formatDate', () => {
	it('formats a date and keeps text that is not a date', () => {
		expect(formatDate('2024-03-04')).toBe('Mar 4, 2024');
		expect(formatDate('soon')).toBe('soon');
	});
});

describe('itemFacts', () => {
	const rows = (view: ReturnType<typeof itemFacts>) => view.groups.flatMap((group) => group.facts);

	it('groups set fields and lists the unset ones, with no category or section', () => {
		const view = itemFacts(item);
		expect(view.groups.map((group) => group.label)).toEqual(['Size and fit', 'About']);
		const labels = rows(view).map((fact) => fact.label);
		expect(labels).not.toContain('Category');
		expect(labels).not.toContain('Section');
		expect(labels).not.toContain('Brand');
		expect(labels).not.toContain('Quantity');
		expect(rows(view).find((fact) => fact.key === 'acquiredOn')?.value).toBe('Mar 4, 2024');
		expect(rows(view).find((fact) => fact.key === 'color')).toMatchObject({
			value: 'White',
			color: 'white'
		});
		expect(view.notSet).toEqual(['brand', 'model', 'tags', 'notes']);
	});

	it('shows no style rows and no fit notes when none is set', () => {
		const labels = rows(itemFacts(item)).map((fact) => fact.label);
		expect(labels).not.toContain('Fit');
		expect(labels).not.toContain('Fit notes');
	});

	it('puts size, each set style field, then fit notes in Size and fit', () => {
		const jeans: Item = {
			...item,
			category: 'bottoms',
			section: 'Jeans',
			fit: 'relaxed',
			cut: 'wide_leg',
			rise: 'high',
			fitNotes: 'Long on me'
		};
		const [sizeFit] = itemFacts(jeans).groups;
		expect(sizeFit.facts.map(({ label, value }) => ({ label, value }))).toEqual([
			{ label: 'Size', value: "Women's M" },
			{ label: 'Fit', value: 'Relaxed' },
			{ label: 'Cut', value: 'Wide leg' },
			{ label: 'Rise', value: 'High' },
			{ label: 'Fit notes', value: 'Long on me' }
		]);
	});

	it('shows a quantity other than one, and drops an empty group', () => {
		const socks: Item = { ...item, sizeSystem: null, size: null, quantity: 3, unit: 'pair' };
		const view = itemFacts(socks);
		expect(view.groups.map((group) => group.label)).toEqual(['About']);
		expect(rows(view).find((fact) => fact.key === 'quantity')?.value).toBe('3 pairs');
		expect(view.notSet).toContain('size');
	});

	it('shows heel numbers in inches', () => {
		const heels: Item = {
			...item,
			category: 'shoes',
			section: 'Heels',
			heel: 'mid',
			heelShape: 'block',
			heelHeight: 2.7,
			platformHeight: 1.3
		};
		expect(
			rows(itemFacts(heels))
				.filter((fact) => fact.value.endsWith(' in'))
				.map(({ label, value }) => ({ label, value }))
		).toEqual([
			{ label: 'Heel height', value: '2.7 in' },
			{ label: 'Platform', value: '1.3 in' }
		]);
	});
});

describe('itemSummary', () => {
	it('gives the size and the style summary that are set', () => {
		expect(itemSummary(item)).toEqual(["Women's M"]);
		expect(itemSummary({ ...item, fit: 'oversized' })).toEqual(["Women's M", 'Oversized']);
		expect(itemSummary({ ...item, sizeSystem: null, size: null })).toEqual([]);
	});
});

describe('shownPhoto', () => {
	it('gives the chosen photo, else the first one, else null', () => {
		const photos = [photo('a', true), photo('b')];
		expect(shownPhoto(photos, 'b')?.id).toBe('b');
		expect(shownPhoto(photos, 'gone')?.id).toBe('a');
		expect(shownPhoto(photos, null)?.id).toBe('a');
		expect(shownPhoto([], 'a')).toBeNull();
	});
});

describe('tagHints and addTag', () => {
	const inUse = [
		{ name: 'goth', count: 2 },
		{ name: 'summer', count: 5 },
		{ name: 'work', count: 2 }
	];

	it('gives unused tags, most used first', () => {
		expect(tagHints(inUse, 'Goth')).toEqual(['summer', 'work']);
		expect(tagHints(inUse, '', 1)).toEqual(['summer']);
	});

	it('adds a tag once', () => {
		expect(addTag('', 'goth')).toBe('goth');
		expect(addTag('goth, ', 'summer')).toBe('goth, summer');
		expect(addTag('Goth', 'goth')).toBe('Goth');
	});
});

describe('newOption', () => {
	it('gives the typed text only when it is new', () => {
		expect(newOption(['Jeans'], ' Corsets ')).toBe('Corsets');
		expect(newOption(['Jeans'], 'jeans')).toBeNull();
		expect(newOption(['Jeans'], '  ')).toBeNull();
	});
});
