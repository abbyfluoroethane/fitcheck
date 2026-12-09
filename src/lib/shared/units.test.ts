import { describe, expect, it } from 'vitest';
import { defaultUnit, quantityText } from './units';

describe('units', () => {
	it('starts shoes and paired sections as pairs, everything else as each', () => {
		expect(defaultUnit('shoes', 'Boots')).toBe('pair');
		expect(defaultUnit('underwear', 'Socks')).toBe('pair');
		expect(defaultUnit('underwear', 'Tights and hosiery')).toBe('pair');
		expect(defaultUnit('accessories', 'Scarves and gloves')).toBe('pair');
		expect(defaultUnit('tops', 'T-shirts')).toBe('each');
		expect(defaultUnit('', '')).toBe('each');
	});

	it('words the quantity with its unit, and says nothing for one plain item', () => {
		expect(quantityText(1, 'each')).toBeNull();
		expect(quantityText(3, 'each')).toBe('3');
		expect(quantityText(1, 'pair')).toBe('1 pair');
		expect(quantityText(6, 'pair')).toBe('6 pairs');
		expect(quantityText(2, 'pack')).toBe('2 packs');
	});
});
