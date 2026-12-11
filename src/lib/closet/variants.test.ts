import { describe, expect, it } from 'vitest';
import type { Item } from '../shared/types';
import { collapseVariants, distinctInOrder, sortSizes } from './variants';

const item = (id: string, groupId: string, photo: string | null = null): Item => ({
	id,
	groupId,
	category: 'tops',
	section: 'Sweaters and cardigans',
	name: 'Mock neck sweater',
	brand: null,
	model: null,
	color: 'black',
	colorSecondary: null,
	size: null,
	fit: null,
	quantity: 1,
	unit: 'each',
	status: 'ok',
	notes: '',
	acquiredOn: null,
	archivedAt: null,
	createdAt: '2026-01-01T00:00:00Z',
	updatedAt: '2026-01-01T00:00:00Z',
	tags: [],
	primaryPhotoId: photo
});

describe('collapseVariants', () => {
	it('makes one card per group, in first order, showing a variant with a photo', () => {
		const cards = collapseVariants([
			item('A', 'G1'),
			item('B', 'G2'),
			item('C', 'G1', 'P1'),
			item('D', 'G1')
		]);
		expect(cards.map((card) => card.item.id)).toEqual(['C', 'B']);
		expect(cards[0].variants.map((entry) => entry.id)).toEqual(['A', 'C', 'D']);
		expect(cards[1].variants).toHaveLength(1);
	});
});

describe('distinctInOrder', () => {
	it('drops empty values and repeats', () => {
		expect(distinctInOrder(['XL', null, 'XXL', 'XL', ''])).toEqual(['XL', 'XXL']);
	});
});

describe('sortSizes', () => {
	it('puts letter sizes in order, then the rest with numbers in order', () => {
		expect(sortSizes(['XXL', 'XL', 'S', '2XL'])).toEqual(['S', 'XL', 'XXL', '2XL']);
		expect(sortSizes(['W 10', 'W 8', 'M'])).toEqual(['M', 'W 8', 'W 10']);
	});
});
