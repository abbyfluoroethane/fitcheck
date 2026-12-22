import { describe, expect, it } from 'vitest';
import type { Item } from '../shared/types';
import { NO_STYLE } from '../shared/styles';
import { collapseVariants, distinctInOrder, sizeLabels } from './variants';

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
	sizeSystem: null,
	size: null,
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

describe('sizeLabels', () => {
	it('gives the short labels small to large, once each', () => {
		const sized = (id: string, sizeSystem: Item['sizeSystem'], size: string | null): Item => ({
			...item(id, 'G1'),
			sizeSystem,
			size
		});
		expect(
			sizeLabels([
				sized('A', 'unisex', '2XL'),
				sized('B', 'unisex', 'S'),
				sized('C', 'womens_numeric', '10'),
				sized('D', 'unisex', '2XL'),
				sized('E', 'womens_numeric', '8'),
				sized('F', null, null)
			])
		).toEqual(['S', '2XL', 'W 8', 'W 10']);
	});
});
