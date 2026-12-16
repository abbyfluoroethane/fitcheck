import { describe, expect, it } from 'vitest';
import {
	cleanNumber,
	emptyStyle,
	hasShortsSwitch,
	hasStyle,
	listControl,
	numberError,
	optionsWith,
	pickerSpecs,
	showsShortsSwitch,
	startShortsMode,
	stylePost,
	styleStateFrom,
	visibleSpecs,
	withHeelHeight
} from './style-picker';

const fields = (specs: { field: string }[]) => specs.map((spec) => spec.field);
const specOf = (category: Parameters<typeof pickerSpecs>[0], section: string, field: string) =>
	pickerSpecs(category, section).find((spec) => spec.field === field)!;

describe('style picker', () => {
	it('makes the state from stored or posted values', () => {
		const state = styleStateFrom({ fit: 'loose', inseam: 5, cut: null, rise: '' });
		expect(state.fit).toBe('loose');
		expect(state.inseam).toBe('5');
		expect(state.cut).toBe('');
		expect(state.rise).toBe('');
		expect(hasStyle(state)).toBe(true);
		expect(hasStyle(emptyStyle())).toBe(false);
	});

	it('picks the control per field, the same in every category', () => {
		expect(listControl(specOf('bottoms', 'Jeans', 'fit'))).toBe('segmented');
		expect(listControl(specOf('bottoms', 'Jeans', 'rise'))).toBe('segmented');
		expect(listControl(specOf('shoes', 'Heels', 'heel'))).toBe('segmented');
		expect(listControl(specOf('bottoms', 'Jeans', 'length'))).toBe('chips');
		expect(listControl(specOf('dresses_skirts', 'Dresses', 'length'))).toBe('chips');
		expect(listControl(specOf('tops', 'T-shirts', 'silhouette'))).toBe('select');
		expect(listControl(specOf('bottoms', 'Jeans', 'cut'))).toBe('select');
		expect(listControl(specOf('tops', 'T-shirts', 'neckline'))).toBe('select');
		expect(listControl(specOf('tops', 'T-shirts', 'sleeve'))).toBe('chips');
		expect(listControl(specOf('dresses_skirts', 'Dresses', 'silhouette'))).toBe('select');
	});

	it('adds a stored value that the list of the category does not have', () => {
		const length = specOf('bottoms', 'Jeans', 'length');
		expect(optionsWith(length, 'full')).toBe(length.kind === 'list' ? length.options : null);
		expect(optionsWith(length, '').length).toBe(4);
		const options = optionsWith(length, 'midi');
		expect(options.at(-1)).toEqual({ value: 'midi', label: 'Midi' });
		expect(optionsWith(length, 'odd').at(-1)).toEqual({ value: 'odd', label: 'odd' });
	});

	it('limits the fields with only', () => {
		expect(fields(pickerSpecs('bottoms', 'Jeans', ['fit']))).toEqual(['fit']);
		expect(pickerSpecs('accessories', 'Bags', ['fit'])).toEqual([]);
	});

	it('posts each shown field, trimmed, and nothing else', () => {
		const state = {
			...emptyStyle(),
			fit: 'loose',
			cut: 'straight',
			neckline: 'crew',
			inseam: ' 5 '
		};
		expect(stylePost(state, pickerSpecs('bottoms', 'Shorts'))).toEqual({
			fit: 'loose',
			rise: '',
			length: '',
			inseam: '5'
		});
		expect(stylePost(state, pickerSpecs('bottoms', 'Jeans'))).toEqual({
			fit: 'loose',
			cut: 'straight',
			rise: '',
			length: ''
		});
	});

	it('checks and cleans a typed number', () => {
		expect(numberError('inseam', '', 'bottoms', 'Shorts')).toBeNull();
		expect(numberError('inseam', '5 in', 'bottoms', 'Shorts')).toBeNull();
		expect(numberError('inseam', '30', 'bottoms', 'Shorts')).toMatch(/^Inseam: enter/);
		expect(numberError('inseam', '5.3', 'bottoms', 'Shorts')).toMatch(/half inches/);
		expect(numberError('heelHeight', 'tall', 'shoes', 'Heels')).toMatch(/^Heel height/);
		expect(cleanNumber('inseam', '5 in')).toBe('5');
		expect(cleanNumber('heelHeight', '2.50')).toBe('2.5');
		expect(cleanNumber('heelHeight', '')).toBe('');
		expect(cleanNumber('heelHeight', 'tall')).toBe('tall');
	});

	describe('heel height fills the heel class', () => {
		it('fills an empty class and follows the height while it is auto', () => {
			let next = withHeelHeight(emptyStyle(), '0.5', false);
			expect(next).toMatchObject({ auto: true, state: { heel: 'flat', heelHeight: '0.5' } });
			next = withHeelHeight(next.state, '3', next.auto);
			expect(next).toMatchObject({ auto: true, state: { heel: 'mid' } });
			next = withHeelHeight(next.state, '4', next.auto);
			expect(next.state.heel).toBe('high');
		});

		it('clears an auto class when the height is cleared or not a number', () => {
			const filled = withHeelHeight(emptyStyle(), '2', false);
			expect(withHeelHeight(filled.state, '', true).state.heel).toBe('');
			expect(withHeelHeight(filled.state, 'x', true).state.heel).toBe('');
		});

		it('keeps a class that the user chose', () => {
			const state = { ...emptyStyle(), heel: 'high' };
			expect(withHeelHeight(state, '0.5', false)).toMatchObject({
				auto: false,
				state: { heel: 'high', heelHeight: '0.5' }
			});
		});
	});

	describe('shorts switch', () => {
		const shorts = pickerSpecs('bottoms', 'Shorts');

		it('is there only when both length and inseam are offered', () => {
			expect(hasShortsSwitch(shorts)).toBe(true);
			expect(hasShortsSwitch(pickerSpecs('bottoms', 'Jeans'))).toBe(false);
		});

		it('starts on the field that has a value, else the remembered mode, else inches', () => {
			const state = emptyStyle();
			expect(startShortsMode(state, null)).toBe('inches');
			expect(startShortsMode(state, 'length')).toBe('length');
			expect(startShortsMode(state, 'junk')).toBe('inches');
			expect(startShortsMode({ ...state, length: 'short' }, 'inches')).toBe('length');
			expect(startShortsMode({ ...state, inseam: '5' }, 'length')).toBe('inches');
		});

		it('shows the field of the mode, or both when both have a value', () => {
			const state = emptyStyle();
			expect(fields(visibleSpecs(shorts, 'inches', state))).toEqual(['fit', 'rise', 'inseam']);
			expect(fields(visibleSpecs(shorts, 'length', state))).toEqual(['fit', 'rise', 'length']);
			const both = { ...state, length: 'short', inseam: '5' };
			expect(fields(visibleSpecs(shorts, 'inches', both))).toEqual([
				'fit',
				'rise',
				'length',
				'inseam'
			]);
			expect(showsShortsSwitch(shorts, both)).toBe(false);
			expect(showsShortsSwitch(shorts, state)).toBe(true);
			const jeans = pickerSpecs('bottoms', 'Jeans');
			expect(visibleSpecs(jeans, 'inches', state)).toEqual(jeans);
		});
	});
});
