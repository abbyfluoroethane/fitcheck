import { describe, expect, it } from 'vitest';
import {
	clearChoice,
	hasChoice,
	pickerFrom,
	pickerKind,
	pickerPost,
	pickerSystems,
	preferredSystem,
	sizeFieldsFromPost,
	switchSystem
} from './size-picker';

describe('size picker', () => {
	it('picks the kind of control for each system', () => {
		expect(pickerKind('unisex')).toBe('chips');
		expect(pickerKind('womens_numeric')).toBe('chips');
		expect(pickerKind('womens_shoe')).toBe('select');
		expect(pickerKind('waist')).toBe('waist');
		expect(pickerKind('bra')).toBe('bra');
		expect(pickerKind('one_size')).toBe('one');
		expect(pickerKind('other')).toBe('text');
	});

	it('starts on the remembered system when the category offers it', () => {
		expect(preferredSystem('tops', 'T-shirts', null)).toBe('unisex');
		expect(preferredSystem('tops', 'T-shirts', 'womens_numeric')).toBe('womens_numeric');
		expect(preferredSystem('tops', 'T-shirts', 'womens_shoe')).toBe('unisex');
		expect(preferredSystem('tops', 'T-shirts', 'other')).toBe('unisex');
		expect(preferredSystem('underwear', 'Bras', null)).toBe('bra');
	});

	it('posts nothing until a size is chosen', () => {
		const state = pickerFrom({ sizeSystem: null, size: null, sizeWidth: null }, 'unisex');
		expect(hasChoice(state)).toBe(false);
		expect(pickerPost(state)).toEqual({ sizeSystem: '', size: '', sizeWidth: '' });
		expect(pickerPost({ ...state, value: 'XL' })).toEqual({
			sizeSystem: 'unisex',
			size: 'XL',
			sizeWidth: ''
		});
	});

	it('joins the parts of waist and bra sizes, and posts a part alone for the server to check', () => {
		const waist = pickerFrom({ sizeSystem: 'waist', size: '32x30', sizeWidth: null }, 'unisex');
		expect(waist).toMatchObject({ waist: '32', inseam: '30' });
		expect(pickerPost(waist).size).toBe('32x30');
		expect(pickerPost({ ...waist, inseam: '' }).size).toBe('32');
		const bra = pickerFrom({ sizeSystem: 'bra', size: '38DD', sizeWidth: null }, 'unisex');
		expect(bra).toMatchObject({ band: '38', cup: 'DD' });
		expect(pickerPost({ ...bra, cup: '' })).toEqual({
			sizeSystem: 'bra',
			size: '38',
			sizeWidth: ''
		});
	});

	it('keeps the width across shoe systems only, and posts it only for shoes', () => {
		const shoe = pickerFrom({ sizeSystem: 'womens_shoe', size: '13', sizeWidth: 'wide' }, 'unisex');
		expect(pickerPost(shoe)).toEqual({ sizeSystem: 'womens_shoe', size: '13', sizeWidth: 'wide' });
		expect(switchSystem(shoe, 'mens_shoe')).toMatchObject({ value: '', width: 'wide' });
		expect(switchSystem(shoe, 'unisex')).toMatchObject({ value: '', width: '' });
		expect(clearChoice(shoe)).toMatchObject({ system: 'womens_shoe', value: '', width: '' });
	});

	it('marks one size as chosen, and reads a refused post back', () => {
		const one = pickerFrom({ sizeSystem: 'one_size', size: null, sizeWidth: null }, 'unisex');
		expect(pickerPost(one)).toEqual({ sizeSystem: 'one_size', size: '', sizeWidth: '' });
		expect(
			sizeFieldsFromPost({ sizeSystem: 'womens_shoe', size: '13', sizeWidth: 'bogus' })
		).toEqual({ sizeSystem: 'womens_shoe', size: '13', sizeWidth: null });
	});

	it('adds the current system to the list when the category does not offer it', () => {
		expect(pickerSystems('accessories', 'Hats', 'womens_shoe')).toEqual([
			'one_size',
			'unisex',
			'womens',
			'womens_shoe',
			'other'
		]);
		expect(pickerSystems('tops', '', 'unisex').at(-1)).toBe('other');
	});
});
