import { describe, expect, it } from 'vitest';
import {
	SIZE_SYSTEMS,
	braBandError,
	compareSizes,
	formatSize,
	normalizeSize,
	parseLegacySize,
	resolveSize,
	sizeFilterValues,
	sizeSystemsFor,
	sizeValues,
	type SizeFields,
	type SizeSystem
} from './sizes';

const ok = (system: SizeSystem, raw: string) => {
	const check = normalizeSize(system, raw);
	if (!check.ok) throw new Error(`${system} ${raw}: ${check.message}`);
	return check.size;
};
const bad = (system: SizeSystem, raw: string) => {
	const check = normalizeSize(system, raw);
	return check.ok ? null : check.message;
};
const fields = (
	sizeSystem: SizeSystem | null,
	size: string | null,
	sizeWidth: SizeFields['sizeWidth'] = null
): SizeFields => ({ sizeSystem, size, sizeWidth });

describe('size lists', () => {
	it('has each list small to large', () => {
		expect(sizeValues('unisex')).toEqual(['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL']);
		expect(sizeValues('womens_numeric')).toEqual([
			'00',
			'0',
			'2',
			'4',
			'6',
			'8',
			'10',
			'12',
			'14',
			'16',
			'18',
			'20',
			'22',
			'24'
		]);
		expect(sizeValues('womens_plus')).toEqual(['1X', '2X', '3X', '4X', '5X']);
		expect(sizeValues('womens_plus_numeric')[0]).toBe('14W');
		expect(sizeValues('womens_plus_numeric').at(-1)).toBe('32W');
		expect(sizeValues('womens_shoe')).toHaveLength(21);
		expect(sizeValues('womens_shoe').slice(0, 3)).toEqual(['5', '5.5', '6']);
		expect(sizeValues('mens_shoe').at(-1)).toBe('15');
		for (const system of ['waist', 'bra', 'one_size', 'other'] as const) {
			expect(sizeValues(system)).toEqual([]);
		}
	});

	it('offers the systems of each category, the default first and other last', () => {
		expect(sizeSystemsFor('tops')[0]).toBe('unisex');
		expect(sizeSystemsFor('bottoms')[0]).toBe('womens_numeric');
		expect(sizeSystemsFor('shoes')).toEqual(['womens_shoe', 'mens_shoe', 'other']);
		expect(sizeSystemsFor('underwear', 'Bras')[0]).toBe('bra');
		expect(sizeSystemsFor('underwear', 'Socks')[0]).toBe('womens');
		expect(sizeSystemsFor('accessories')[0]).toBe('one_size');
		expect(sizeSystemsFor('')).toEqual([...SIZE_SYSTEMS]);
		for (const category of ['tops', 'bottoms', 'shoes'] as const) {
			expect(sizeSystemsFor(category).at(-1)).toBe('other');
		}
	});
});

describe('normalizeSize', () => {
	it('takes the usual spellings', () => {
		expect(ok('unisex', 'xxl')).toBe('2XL');
		expect(ok('unisex', "Men's XXXL")).toBe('3XL');
		expect(ok('unisex', 'x-large')).toBe('XL');
		expect(ok('womens', 'medium')).toBe('M');
		expect(ok('womens', 'W XL')).toBe('XL');
		expect(ok('womens_numeric', '02')).toBe('2');
		expect(ok('womens_numeric', '00')).toBe('00');
		expect(ok('womens_numeric', 'W 22')).toBe('22');
		expect(ok('womens_plus', '3x')).toBe('3X');
		expect(ok('womens_plus_numeric', '22 plus')).toBe('22W');
		expect(ok('womens_plus_numeric', '22w')).toBe('22W');
		expect(ok('womens_shoe', '13.0')).toBe('13');
		expect(ok('womens_shoe', '9 1/2')).toBe('9.5');
		expect(ok('womens_shoe', "Women's 13")).toBe('13');
		expect(ok('mens_shoe', 'M 11.5')).toBe('11.5');
		expect(ok('waist', '32x30')).toBe('32x30');
		expect(ok('waist', 'W32 L30')).toBe('32x30');
		expect(ok('waist', '34')).toBe('34');
		expect(ok('bra', '38 dd')).toBe('38DD');
		expect(ok('bra', '36F')).toBe('36DDD');
		expect(ok('other', '  3X-4X ')).toBe('3X-4X');
		expect(normalizeSize('one_size', 'whatever')).toEqual({ ok: true, size: null });
	});

	it('refuses values that are not in the list, and says which are', () => {
		expect(bad('unisex', '5XL')).toMatch(/XS, S, M/);
		expect(bad('womens_numeric', '26')).toMatch(/24/);
		expect(bad('womens_numeric', '7')).toBeTruthy();
		expect(bad('womens_plus_numeric', '12')).toBeTruthy();
		expect(bad('womens_shoe', '4.5')).toBeTruthy();
		expect(bad('womens_shoe', '13.25')).toBeTruthy();
		expect(bad('mens_shoe', '5')).toBeTruthy();
		expect(bad('waist', '50')).toMatch(/waist/i);
		expect(bad('waist', '32x40')).toMatch(/inseam/i);
		expect(bad('bra', '38E')).toMatch(/cup/i);
		expect(bad('bra', 'DD')).toBeTruthy();
		expect(bad('unisex', '')).toBe('Choose a size');
		expect(bad('other', ' ')).toBe('Type the size');
		expect(bad('other', 'x'.repeat(41))).toMatch(/40/);
	});

	it('checks the bra band: whole numbers 28 to 50', () => {
		expect(braBandError('27')).toBeTruthy();
		expect(braBandError('28')).toBeNull();
		expect(braBandError('50')).toBeNull();
		expect(braBandError('51')).toBeTruthy();
		expect(braBandError('3a')).toBeTruthy();
		expect(braBandError('')).toBe('Enter the band');
		expect(bad('bra', '27C')).toBeTruthy();
		expect(bad('bra', '51C')).toBeTruthy();
		expect(ok('bra', '28AA')).toBe('28AA');
		expect(ok('bra', '50K')).toBe('50K');
	});
});

describe('formatSize', () => {
	const cases: [SizeFields, string | null, string | null][] = [
		[fields(null, null), null, null],
		[fields('unisex', '2XL'), '2XL', 'Unisex 2XL'],
		[fields('womens', 'XL'), 'W XL', "Women's XL"],
		[fields('womens_numeric', '22'), 'W 22', "Women's 22"],
		[fields('womens_plus', '3X'), '3X', "Women's plus 3X"],
		[fields('womens_plus_numeric', '22W'), '22W', "Women's plus 22W"],
		[fields('waist', '32x30'), '32×30', 'Waist 32, inseam 30'],
		[fields('waist', '32'), '32 waist', 'Waist 32'],
		[fields('womens_shoe', '13'), 'W 13', "Women's 13"],
		[fields('womens_shoe', '13', 'wide'), 'W 13 Wide', "Women's 13, wide"],
		[fields('mens_shoe', '11.5', 'extra_wide'), 'M 11.5 Extra wide', "Men's 11.5, extra wide"],
		[fields('bra', '38DD'), '38DD', 'Bra 38DD'],
		[fields('one_size', null), 'One size', 'One size'],
		[fields('other', '3X-4X'), '3X-4X', '3X-4X'],
		[fields(null, 'Legacy'), 'Legacy', 'Legacy']
	];
	it.each(cases)('%o is %s, long %s', (size, short, long) => {
		expect(formatSize(size, 'short')).toBe(short);
		expect(formatSize(size, 'long')).toBe(long);
	});
});

describe('compareSizes', () => {
	it('sorts by system, then small to large, with no size last', () => {
		const list = [
			fields(null, null),
			fields('other', 'b'),
			fields('unisex', '2XL'),
			fields('womens_shoe', '10'),
			fields('unisex', 'S'),
			fields('womens_numeric', '10'),
			fields('womens_numeric', '8'),
			fields('other', 'a'),
			fields('bra', '38C'),
			fields('bra', '36DD'),
			fields('bra', '36B'),
			fields('waist', '32x30'),
			fields('waist', '30x32'),
			fields('womens_shoe', '9.5')
		];
		expect([...list].sort(compareSizes).map((entry) => formatSize(entry))).toEqual([
			'S',
			'2XL',
			'W 8',
			'W 10',
			'30×32',
			'32×30',
			'W 9.5',
			'W 10',
			'36B',
			'36DD',
			'38C',
			'a',
			'b',
			null
		]);
	});
});

describe('parseLegacySize', () => {
	const cases: [string, string, string | null, SizeFields][] = [
		['tops', 'Long sleeves and turtlenecks', 'XL', fields('unisex', 'XL')],
		['tops', 'Long sleeves and turtlenecks', 'XXL', fields('unisex', '2XL')],
		['tops', 'T-shirts', "Men's XXL", fields('unisex', '2XL')],
		['tops', 'T-shirts', "Women's L", fields('womens', 'L')],
		['bottoms', 'Pants and trousers', '22 Plus', fields('womens_plus_numeric', '22W')],
		['bottoms', 'Pants and trousers', '24 Plus', fields('womens_plus_numeric', '24W')],
		['bottoms', 'Jeans', '12', fields('womens_numeric', '12')],
		['bottoms', 'Jeans', '32x30', fields('waist', '32x30')],
		['bottoms', 'Jeans', "Men's 34", fields('waist', '34')],
		['shoes', 'Flats and Mary Janes', '13', fields('womens_shoe', '13')],
		['shoes', 'Flats and Mary Janes', "Women's 13", fields('womens_shoe', '13')],
		['shoes', 'Boots', "Men's 11.5", fields('mens_shoe', '11.5')],
		['shoes', 'Boots', '10 Wide', fields('womens_shoe', '10', 'wide')],
		['shoes', 'Boots', '9.5W', fields('womens_shoe', '9.5', 'wide')],
		['shoes', 'Boots', '9 narrow', fields('womens_shoe', '9', 'narrow')],
		['underwear', 'Bras', '38DD', fields('bra', '38DD')],
		['underwear', 'Tights and hosiery', '3X-4X', fields('other', '3X-4X')],
		['tops', 'T-shirts', '3X', fields('womens_plus', '3X')],
		['accessories', 'Hats', 'One size', fields('one_size', null)],
		['tops', 'T-shirts', 'Kids 10', fields('other', 'Kids 10')],
		['shoes', 'Boots', 'EU 40', fields('other', 'EU 40')],
		['tops', 'T-shirts', '   ', fields(null, null)],
		['tops', 'T-shirts', null, fields(null, null)]
	];
	it.each(cases)('%s / %s: %s', (category, section, text, expected) => {
		expect(parseLegacySize(category as never, section, text)).toEqual(expected);
	});
});

describe('resolveSize', () => {
	const tops = (input: Parameters<typeof resolveSize>[2], current: SizeFields | null = null) =>
		resolveSize('tops', 'T-shirts', input, current);

	it('keeps the size when a write does not touch it', () => {
		const current = fields('unisex', 'XL');
		expect(tops({}, current)).toEqual({ ok: true, fields: current });
	});

	it('checks a system and size, and clears with a null system or size', () => {
		expect(tops({ sizeSystem: 'womens_numeric', size: '22' })).toEqual({
			ok: true,
			fields: fields('womens_numeric', '22')
		});
		expect(tops({ sizeSystem: null }, fields('unisex', 'XL'))).toEqual({
			ok: true,
			fields: fields(null, null)
		});
		expect(tops({ size: null }, fields('unisex', 'XL'))).toEqual({
			ok: true,
			fields: fields(null, null)
		});
		const wrong = tops({ sizeSystem: 'womens_numeric', size: 'XL' });
		expect(wrong.ok).toBe(false);
		if (!wrong.ok) expect(wrong.issues[0].path).toBe('size');
	});

	it('reads a size with no system as legacy text, or in the stored system', () => {
		expect(tops({ size: 'xxl' })).toEqual({ ok: true, fields: fields('unisex', '2XL') });
		expect(tops({ size: '22' }, fields('womens_numeric', '10'))).toEqual({
			ok: true,
			fields: fields('womens_numeric', '22')
		});
		expect(tops({ size: 'XL' }, fields('other', 'weird'))).toEqual({
			ok: true,
			fields: fields('unisex', 'XL')
		});
		expect(tops({ size: 'XL' }, fields('womens_numeric', '10')).ok).toBe(false);
	});

	it('keeps the size when only the system is sent again, and needs one for a new system', () => {
		expect(tops({ sizeSystem: 'unisex' }, fields('unisex', 'XL'))).toEqual({
			ok: true,
			fields: fields('unisex', 'XL')
		});
		expect(tops({ sizeSystem: 'womens' }, fields('unisex', 'XL')).ok).toBe(false);
		expect(tops({ sizeSystem: 'one_size' })).toEqual({
			ok: true,
			fields: fields('one_size', null)
		});
	});

	it('takes a width only for shoes, and keeps it across shoe systems', () => {
		const shoes = (input: Parameters<typeof resolveSize>[2], current: SizeFields | null = null) =>
			resolveSize('shoes', 'Boots', input, current);
		expect(shoes({ sizeSystem: 'womens_shoe', size: '13', sizeWidth: 'wide' })).toEqual({
			ok: true,
			fields: fields('womens_shoe', '13', 'wide')
		});
		expect(shoes({ sizeWidth: 'narrow' }, fields('womens_shoe', '13', 'wide'))).toEqual({
			ok: true,
			fields: fields('womens_shoe', '13', 'narrow')
		});
		expect(
			shoes({ sizeSystem: 'mens_shoe', size: '11' }, fields('womens_shoe', '13', 'wide'))
		).toEqual({ ok: true, fields: fields('mens_shoe', '11', 'wide') });
		const top = tops({ sizeSystem: 'unisex', size: 'XL', sizeWidth: 'wide' });
		expect(top.ok).toBe(false);
		if (!top.ok) expect(top.issues[0].path).toBe('sizeWidth');
		expect(tops({ sizeSystem: 'unisex', size: 'L' }, fields('womens_shoe', '9', 'wide'))).toEqual({
			ok: true,
			fields: fields('unisex', 'L')
		});
	});
});

describe('sizeFilterValues', () => {
	it('gives the spelling of every system that can read the text', () => {
		expect(sizeFilterValues('xxl')).toEqual(['xxl', '2xl']);
		expect(sizeFilterValues('XL')).toEqual(['xl']);
		expect(sizeFilterValues('22')).toEqual(expect.arrayContaining(['22', '22w']));
		expect(sizeFilterValues('xxl', 'womens_numeric')).toEqual(['xxl']);
	});
});
