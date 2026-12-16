import { describe, expect, it } from 'vitest';
import type { Item, Photo } from '../../shared/types';
import { NO_STYLE } from '../../shared/styles';
import { addTag, formatDate, itemFacts, newOption, shownPhoto, tagHints } from './item-view';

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
	it('lists the facts with labels and empty values for unset fields', () => {
		const facts = itemFacts(item);
		expect(facts[0]).toEqual({ label: 'Category', value: 'Tops' });
		expect(facts.find((fact) => fact.label === 'Brand')?.value).toBe('');
		expect(facts.find((fact) => fact.label === 'Acquired on')?.value).toBe('Mar 4, 2024');
	});

	it('shows no style rows and no fit notes when none is set', () => {
		const labels = itemFacts(item).map((fact) => fact.label);
		expect(labels).not.toContain('Fit');
		expect(labels).not.toContain('Fit notes');
	});

	it('shows one row for each set style field, then fit notes, after the size', () => {
		const jeans: Item = {
			...item,
			category: 'bottoms',
			section: 'Jeans',
			fit: 'loose',
			cut: 'wide_leg',
			rise: 'high',
			fitNotes: 'Long on me'
		};
		const facts = itemFacts(jeans);
		const at = facts.findIndex((fact) => fact.label === 'Size');
		expect(facts.slice(at + 1, at + 5)).toEqual([
			{ label: 'Fit', value: 'Loose' },
			{ label: 'Cut', value: 'Wide leg' },
			{ label: 'Rise', value: 'High' },
			{ label: 'Fit notes', value: 'Long on me' }
		]);
		expect(facts[at + 5].label).toBe('Quantity');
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
		expect(itemFacts(heels).filter((fact) => fact.value.endsWith(' in'))).toEqual([
			{ label: 'Heel height', value: '2.7 in' },
			{ label: 'Platform', value: '1.3 in' }
		]);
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
