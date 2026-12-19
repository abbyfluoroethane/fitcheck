import { describe, expect, it } from 'vitest';
import {
	ALL_OPTIONS,
	CUTS,
	FITS,
	LENGTHS,
	findOption,
	heelClass,
	normalizeStyle,
	NO_STYLE,
	parseLegacyStyle,
	styleFieldsFor,
	styleLabel,
	styleRows,
	styleSummary,
	type StyleValues
} from './styles';
import type { Category } from './types';

const fields = (category: Category | '', section = '') =>
	styleFieldsFor(category, section).map((spec) => spec.field);

const values = (list: { value: string }[]) => list.map((option) => option.value);

const item = (category: Category, section: string, set: Partial<StyleValues>) => ({
	...NO_STYLE,
	category,
	section,
	...set
});

describe('lists', () => {
	it('keeps the order of each list, smallest or lowest first', () => {
		expect(values(FITS)).toEqual(['fitted', 'regular', 'relaxed', 'oversized']);
		expect(values(LENGTHS.dress)).toEqual([
			'micro',
			'mini',
			'above_knee',
			'knee',
			'midi',
			'maxi',
			'floor'
		]);
		expect(values(LENGTHS.shorts)).toEqual(['micro', 'short', 'mid_thigh', 'bermuda']);
		expect(values(CUTS)).toContain('wide_leg');
	});

	it('has every value of a field one time over all its lists', () => {
		for (const list of Object.values(ALL_OPTIONS)) {
			expect(new Set(values(list)).size).toBe(list.length);
		}
		expect(values(ALL_OPTIONS.silhouette)).toEqual(
			expect.arrayContaining(['babydoll', 'pencil', 'peplum'])
		);
	});
});

describe('styleFieldsFor', () => {
	it('gives the fields of each category', () => {
		expect(fields('tops', 'T-shirts')).toEqual([
			'fit',
			'length',
			'silhouette',
			'neckline',
			'sleeve'
		]);
		expect(fields('bottoms', 'Jeans')).toEqual(['fit', 'cut', 'rise', 'length']);
		expect(fields('outerwear', 'Coats')).toEqual(['fit', 'length', 'sleeve']);
		expect(fields('shoes', 'Heels')).toEqual(['heel', 'heelShape', 'heelHeight', 'platformHeight']);
		expect(fields('underwear', 'Socks')).toEqual(['fit']);
		expect(fields('accessories', 'Bags')).toEqual([]);
	});

	it('lets the section change the fields', () => {
		expect(fields('bottoms', 'Shorts')).toEqual(['fit', 'rise', 'length', 'inseam']);
		expect(fields('bottoms', 'leggings')).toEqual(['fit', 'rise', 'length']);
		expect(fields('dresses_skirts', 'Skirts')).toEqual(['fit', 'silhouette', 'length', 'rise']);
		expect(fields('dresses_skirts', 'Dresses')).toEqual([
			'fit',
			'silhouette',
			'length',
			'neckline',
			'sleeve'
		]);
	});

	it('offers the list of the section', () => {
		const silhouettes = (section: string) => {
			const spec = styleFieldsFor('dresses_skirts', section).find((s) => s.field === 'silhouette');
			return spec?.kind === 'list' ? values(spec.options) : [];
		};
		expect(silhouettes('Skirts')).toContain('pencil');
		expect(silhouettes('Skirts')).not.toContain('babydoll');
		expect(silhouettes('Dresses')).toContain('babydoll');
		expect(silhouettes('Jumpers')).toEqual(expect.arrayContaining(['pencil', 'babydoll']));
	});
});

describe('normalizeStyle', () => {
	it.each([
		['cut', 'wide_leg', 'wide_leg'],
		['cut', 'Wide Leg', 'wide_leg'],
		['cut', 'wide-leg', 'wide_leg'],
		['cut', 'straight leg', 'straight'],
		['cut', 'boot cut', 'bootcut'],
		['rise', 'High rise', 'high'],
		['rise', 'ultra high', 'ultra_high'],
		['sleeve', '3/4', 'three_quarter'],
		['sleeve', 'Long sleeves', 'long'],
		['neckline', 'vneck', 'v_neck'],
		['neckline', 'crew neck', 'crew'],
		['neckline', 'turtle neck', 'turtleneck'],
		['silhouette', 'A line', 'a_line'],
		['silhouette', 'fit & flare', 'fit_and_flare'],
		['length', 'Above the knee', 'above_knee'],
		['length', 'mid-thigh', 'mid_thigh'],
		['fit', 'Regular fit', 'regular'],
		['fit', 'loose', 'relaxed'],
		['fit', 'Fitted', 'fitted'],
		['fit', 'tight', 'fitted'],
		['fit', 'Tight fit', 'fitted'],
		['heelShape', 'block heel', 'block']
	] as const)('reads %s %j as %j', (field, raw, expected) => {
		expect(normalizeStyle(field, raw)).toEqual({ ok: true, value: expected });
	});

	it('does not read snug as a cut: snug is a fit status', () => {
		expect(normalizeStyle('fit', 'snug').ok).toBe(false);
	});

	it('clears with null and blank text', () => {
		expect(normalizeStyle('cut', null)).toEqual({ ok: true, value: null });
		expect(normalizeStyle('inseam', '  ')).toEqual({ ok: true, value: null });
	});

	it('refuses a value in no list and names the valid ones for the category', () => {
		const result = normalizeStyle('silhouette', 'banana', 'dresses_skirts', 'Skirts');
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.message).toMatch(/^Silhouette: choose one of a_line/);
			expect(result.message).toContain('pencil');
			expect(result.message).not.toContain('babydoll');
		}
		expect(normalizeStyle('fit', 'A bit loose at the knee').ok).toBe(false);
		expect(normalizeStyle('cut', 3).ok).toBe(false);
	});

	it('reads inches in each form, checks the range and the step', () => {
		for (const raw of [5, '5', '5.0', '5 in', '5"', '5 inches']) {
			expect(normalizeStyle('inseam', raw)).toEqual({ ok: true, value: 5 });
		}
		expect(normalizeStyle('inseam', 2.5)).toEqual({ ok: true, value: 2.5 });
		expect(normalizeStyle('inseam', 2.3).ok).toBe(false);
		expect(normalizeStyle('inseam', 0.5).ok).toBe(false);
		expect(normalizeStyle('inseam', 13).ok).toBe(false);
		expect(normalizeStyle('heelHeight', '2.7')).toEqual({ ok: true, value: 2.7 });
		expect(normalizeStyle('heelHeight', 2.75).ok).toBe(false);
		expect(normalizeStyle('heelHeight', 0)).toEqual({ ok: true, value: 0 });
		expect(normalizeStyle('platformHeight', 4.1).ok).toBe(false);
		expect(normalizeStyle('heelHeight', 'tall').ok).toBe(false);
	});
});

describe('findOption', () => {
	it('gives null for an empty or unknown spelling', () => {
		expect(findOption('cut', '')).toBeNull();
		expect(findOption('cut', 'banana')).toBeNull();
	});
});

describe('heelClass', () => {
	it.each([
		[0, 'flat'],
		[0.9, 'flat'],
		[1, 'low'],
		[2, 'low'],
		[2.1, 'mid'],
		[3.5, 'mid'],
		[3.6, 'high']
	])('%d in is %s', (height, expected) => {
		expect(heelClass(height)).toBe(expected);
	});
});

describe('display', () => {
	it('labels keys and inches', () => {
		expect(styleLabel('cut', 'wide_leg')).toBe('Wide leg');
		expect(styleLabel('heelHeight', 2)).toBe('2 in');
		expect(styleLabel('heelHeight', 2.5)).toBe('2.5 in');
		expect(styleLabel('cut', null)).toBeNull();
		expect(styleLabel('cut', 'unknown_cut')).toBe('unknown_cut');
	});

	it('gives rows in form order, then the fields the category does not offer', () => {
		const rows = styleRows(
			item('tops', 'T-shirts', { neckline: 'crew', fit: 'relaxed', cut: 'straight' })
		);
		expect(rows).toEqual([
			{ field: 'fit', label: 'Fit', value: 'Relaxed' },
			{ field: 'neckline', label: 'Neckline', value: 'Crew' },
			{ field: 'cut', label: 'Cut', value: 'Straight' }
		]);
	});

	it.each([
		[
			item('bottoms', 'Jeans', { rise: 'high', cut: 'straight', fit: 'regular' }),
			'High rise · Straight'
		],
		[item('bottoms', 'Shorts', { rise: 'mid', inseam: 5 }), 'Mid rise · 5 in inseam'],
		[item('bottoms', 'Shorts', { length: 'mid_thigh' }), 'Mid-thigh'],
		[item('dresses_skirts', 'Skirts', { silhouette: 'a_line', length: 'midi' }), 'A-line · Midi'],
		[item('tops', 'T-shirts', { fit: 'oversized', length: 'cropped' }), 'Oversized · Cropped'],
		[item('tops', 'T-shirts', { fit: 'regular', length: 'regular' }), null],
		[item('tops', 'Blouses', { silhouette: 'babydoll', neckline: 'square' }), 'Babydoll · Square'],
		[item('outerwear', 'Coats', { length: 'maxi' }), 'Maxi'],
		[item('shoes', 'Heels', { heelHeight: 2.7, heelShape: 'block' }), '2.7 in block'],
		[item('shoes', 'Heels', { heel: 'high' }), 'High heel'],
		[item('shoes', 'Heels', { heelShape: 'kitten' }), 'Kitten heel'],
		[item('underwear', 'Socks', { fit: 'fitted' }), 'Fitted'],
		[item('accessories', 'Bags', {}), null]
	])('summary %#', (styled, expected) => {
		expect(styleSummary(styled)).toBe(expected);
	});
});

describe('parseLegacyStyle', () => {
	it.each([
		['tops', 'T-shirts', 'Regular fit', { fit: 'regular' }, null],
		['tops', 'T-shirts', 'A bit loose', { fit: 'relaxed' }, null],
		['bottoms', 'Jeans', 'High rise, straight leg', { rise: 'high', cut: 'straight' }, null],
		['bottoms', 'Shorts', 'Mid rise, 5 in inseam', { rise: 'mid', inseam: 5 }, null],
		['dresses_skirts', 'Skirts', 'Above the knee', { length: 'above_knee' }, null],
		['shoes', 'Heels', '2 in heel', { heelHeight: 2, heel: 'low' }, null],
		[
			'shoes',
			'Flats and Mary Janes',
			'1.3 in platform, 2.7 in block heel',
			{ platformHeight: 1.3, heelHeight: 2.7, heelShape: 'block', heel: 'mid' },
			null
		],
		[
			'outerwear',
			'Blazers and vests',
			'Lapel collar, flap pockets, two-button closure',
			{},
			'Lapel collar, flap pockets, two-button closure'
		],
		['outerwear', 'Blazers and vests', 'Shapeless on her', {}, 'Shapeless on her'],
		['bottoms', 'Jeans', 'Straight, wide leg', { cut: 'straight' }, 'wide leg'],
		['accessories', 'Bags', 'Loose', {}, 'Loose'],
		['tops', 'T-shirts', '', {}, null],
		['tops', 'T-shirts', ' , ', {}, null]
	] as const)('%s / %s: %j', (category, section, text, expected, notes) => {
		expect(parseLegacyStyle(category, section, text)).toEqual({ fields: expected, notes });
	});

	it('takes nothing from null', () => {
		expect(parseLegacyStyle('tops', 'T-shirts', null)).toEqual({ fields: {}, notes: null });
	});
});
