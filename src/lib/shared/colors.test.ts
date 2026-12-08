import { describe, expect, it } from 'vitest';
import { colorFromText, colorLabel } from './colors';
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
