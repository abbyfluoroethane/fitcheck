import { describe, expect, it } from 'vitest';
import type { CategorySections } from '../shared/types';
import {
	OTHER_SECTION,
	issuesToMap,
	itemCreateFromForm,
	itemUpdateFromForm,
	parseTags,
	sectionsForCategory
} from './form';

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
};

describe('parseTags', () => {
	it('splits on commas, trims and drops empty parts', () => {
		expect(parseTags(' Goth, summer ,,goth')).toEqual(['Goth', 'summer', 'goth']);
		expect(parseTags('')).toEqual([]);
	});
});

describe('quantity and unit fields', () => {
	it('reads the quantity as a number and leaves blank fields out', () => {
		const base = { category: 'tops', section: 'T-shirts', name: 'Tee' };
		expect(itemCreateFromForm(form({ ...base, quantity: '4', unit: 'pair' }))).toMatchObject({
			quantity: 4,
			unit: 'pair'
		});
		const blank = itemCreateFromForm(form({ ...base, quantity: ' ', unit: '' }));
		expect(blank).not.toHaveProperty('quantity');
		expect(blank).not.toHaveProperty('unit');
		expect(itemCreateFromForm(form({ ...base, quantity: 'two' })).quantity).toBeNaN();
		expect(itemUpdateFromForm(form({ quantity: '2' }))).toEqual({ quantity: 2 });
	});
});

describe('itemCreateFromForm', () => {
	it('turns empty optional fields into null', () => {
		const input = itemCreateFromForm(
			form({
				category: 'tops',
				section: 'T-shirts',
				name: ' Tee ',
				brand: '',
				size: '  ',
				tags: ''
			})
		);
		expect(input).toMatchObject({
			category: 'tops',
			section: 'T-shirts',
			name: ' Tee ',
			brand: null,
			size: null,
			fit: null,
			colorSecondary: null,
			acquiredOn: null,
			color: '',
			tags: []
		});
		expect(input.status).toBeUndefined();
	});

	it('reads the other section text', () => {
		const input = itemCreateFromForm(
			form({ category: 'tops', section: OTHER_SECTION, sectionOther: ' Corsets ', name: 'x' })
		);
		expect(input.section).toBe('Corsets');
	});

	it('keeps a status that the form sends', () => {
		expect(itemCreateFromForm(form({ status: 'love' })).status).toBe('love');
	});
});

describe('itemUpdateFromForm', () => {
	it('leaves out the fields that the form does not send', () => {
		expect(itemUpdateFromForm(form({ name: 'New' }))).toEqual({ name: 'New' });
	});

	it('turns empty nullable fields into null and splits tags', () => {
		const patch = itemUpdateFromForm(
			form({ brand: '', acquiredOn: '', color: '', notes: '', tags: ' Goth, summer ,,goth' })
		);
		expect(patch).toEqual({
			brand: null,
			acquiredOn: null,
			color: '',
			notes: '',
			tags: ['Goth', 'summer', 'goth']
		});
	});
});

describe('issuesToMap', () => {
	it('maps a field to its first message', () => {
		expect(
			issuesToMap([
				{ path: 'name', message: 'Too short' },
				{ path: 'name', message: 'Other' },
				{ path: 'tags.2', message: 'Bad tag' },
				{ path: '', message: 'Whole form' }
			])
		).toEqual({ name: 'Too short', tags: 'Bad tag', _form: 'Whole form' });
	});
});

describe('sectionsForCategory', () => {
	const inUse: CategorySections[] = [
		{
			category: 'tops',
			label: 'Tops',
			count: 3,
			sections: [
				{ section: 'T-shirts', count: 1, isDefault: true },
				{ section: 'Corsets', count: 1, isDefault: false },
				{ section: 'Bustiers', count: 1, isDefault: false }
			]
		},
		{
			category: 'shoes',
			label: 'Shoes',
			count: 1,
			sections: [{ section: 'Clogs', count: 1, isDefault: false }]
		}
	];

	it('gives the defaults, then other sections in use, A to Z', () => {
		const list = sectionsForCategory('tops', inUse);
		expect(list.slice(0, 6)[0]).toBe('T-shirts');
		expect(list.slice(6)).toEqual(['Bustiers', 'Corsets']);
		expect(list.filter((name) => name === 'T-shirts')).toHaveLength(1);
	});

	it('uses only the sections of the category', () => {
		expect(sectionsForCategory('shoes', inUse)).toContain('Clogs');
		expect(sectionsForCategory('bottoms', inUse)).not.toContain('Clogs');
	});
});
