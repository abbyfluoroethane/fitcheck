import { describe, expect, it } from 'vitest';
import { colorFromText, colorLabel, isDenim } from './colors';
import { itemCreateSchema, itemUpdateSchema } from './types';

const base = { category: 'tops', section: 'T-shirts', name: 'Tee' } as const;

describe('color palette', () => {
	it('stores a palette color as its lowercase key', () => {
		expect(itemCreateSchema.parse({ ...base, color: ' Navy ' }).color).toBe('navy');
	});

	it('refuses a color that is not in the palette', () => {
		const result = itemCreateSchema.safeParse({ ...base, color: 'seafoam' });
		expect(result.success).toBe(false);
		expect(result.error?.issues[0].message).toContain('Choose one of: black');
	});

	it('lets the color stay empty and the second color be cleared', () => {
		expect(itemCreateSchema.parse(base).color).toBe('');
		expect(itemUpdateSchema.parse({ colorSecondary: '' }).colorSecondary).toBeNull();
		expect(itemUpdateSchema.parse({}).colorSecondary).toBeUndefined();
	});

	it('reads other words for a palette color in imported text', () => {
		expect(colorFromText('Grey')).toBe('gray');
		expect(colorFromText('olive')).toBe('green');
		expect(colorFromText('seafoam')).toBeNull();
	});

	it('shows the label of a key and an unknown value as it is', () => {
		expect(colorLabel('burgundy')).toBe('Burgundy');
		expect(colorLabel('legacy text')).toBe('legacy text');
	});
});

describe('denim washes', () => {
	it('accepts a wash as the color and reads wash words in imported text', () => {
		expect(itemCreateSchema.parse({ ...base, color: 'denim_dark' }).color).toBe('denim_dark');
		expect(colorFromText('Light wash')).toBe('denim_light');
		expect(colorFromText('denim')).toBe('denim_medium');
		expect(colorLabel('denim_black')).toBe('Black wash');
	});

	it('knows a denim item by its section or name', () => {
		expect(isDenim('Jeans', 'Straight leg')).toBe(true);
		expect(isDenim('Jackets', 'Denim jacket')).toBe(true);
		expect(isDenim('Blouses and button-ups', 'Chambray shirt')).toBe(true);
		expect(isDenim('T-shirts', 'Band tee')).toBe(false);
	});
});

describe('quantity', () => {
	it('defaults to 1 and refuses 0, fractions and more than 999', () => {
		expect(itemCreateSchema.parse(base).quantity).toBe(1);
		for (const quantity of [0, 1.5, 1000, Number.NaN]) {
			expect(itemCreateSchema.safeParse({ ...base, quantity }).success).toBe(false);
		}
		expect(itemCreateSchema.safeParse({ ...base, unit: 'dozen' }).success).toBe(false);
	});
});
