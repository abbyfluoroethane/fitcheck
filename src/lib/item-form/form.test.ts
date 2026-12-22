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
			fitNotes: null,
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

	it('reads the location and the wear state, and leaves empty ones out', () => {
		const input = itemCreateFromForm(form({ locationId: 'L1', wear: 'dirty' }));
		expect(input.locationId).toBe('L1');
		expect(input.wear).toBe('dirty');
		const empty = itemCreateFromForm(form({ locationId: '', wear: '' }));
		expect('locationId' in empty).toBe(false);
		expect('wear' in empty).toBe(false);
	});
});

describe('itemUpdateFromForm', () => {
	it('leaves out the fields that the form does not send', () => {
		expect(itemUpdateFromForm(form({ name: 'New' }))).toEqual({ name: 'New' });
	});

	it('moves the variant and sets its wear state', () => {
		expect(itemUpdateFromForm(form({ locationId: 'L2', wear: 'dirty' }))).toEqual({
			locationId: 'L2',
			wear: 'dirty'
		});
		expect(itemUpdateFromForm(form({ locationId: '', wear: '' }))).toEqual({});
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

describe('style fields', () => {
	const base = { category: 'bottoms', section: 'Jeans', name: 'Jeans' };

	it('reads the posted style fields for create, blank as null, absent left out', () => {
		const input = itemCreateFromForm(
			form({ ...base, fit: 'loose', cut: 'wide_leg', rise: '', inseam: '5', fitNotes: ' Long ' })
		);
		expect(input).toMatchObject({
			fit: 'loose',
			cut: 'wide_leg',
			rise: null,
			inseam: '5',
			fitNotes: 'Long'
		});
		expect(input).not.toHaveProperty('neckline');
		expect(input).not.toHaveProperty('heelHeight');
	});

	it('clears a posted empty style field on update and leaves the others out', () => {
		const patch = itemUpdateFromForm(
			form({ fit: '', cut: 'straight', heelHeight: '2.5', platformHeight: '', fitNotes: '' })
		);
		expect(patch).toEqual({
			fit: null,
			cut: 'straight',
			heelHeight: '2.5',
			platformHeight: null,
			fitNotes: null
		});
	});

	it('posts a fit status, and clears the one set by hand with an empty value', () => {
		expect(itemUpdateFromForm(form({ fitStatus: 'snug' }))).toEqual({ fitStatus: 'snug' });
		expect(itemUpdateFromForm(form({ fitStatus: '' }))).toEqual({ fitStatus: null });
	});

	it('does not touch a style field that the form does not post', () => {
		expect(itemUpdateFromForm(form({ category: 'tops', fit: 'fitted' }))).toEqual({
			category: 'tops',
			fit: 'fitted'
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
