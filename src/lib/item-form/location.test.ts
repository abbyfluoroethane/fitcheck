import { describe, expect, it } from 'vitest';
import { isWear, lastWornText, locationName, quickAddLocation } from './location';

const locations = [
	{ id: 'L1', name: 'Closet', isDefault: false },
	{ id: 'L2', name: 'Dresser', isDefault: true },
	{ id: 'L3', name: 'Cabin', isDefault: false }
];

describe('quickAddLocation', () => {
	it('starts on the closet filter first', () => {
		expect(quickAddLocation(locations, { param: 'L3', currentId: 'L1' })).toBe('L3');
	});

	it('then on the current location', () => {
		expect(quickAddLocation(locations, { param: null, currentId: 'L1' })).toBe('L1');
	});

	it('then on the default', () => {
		expect(quickAddLocation(locations, {})).toBe('L2');
	});

	it('skips an id that is not in the list', () => {
		expect(quickAddLocation(locations, { param: 'gone', currentId: 'old' })).toBe('L2');
	});

	it('takes the first when none is the default, and gives empty for no list', () => {
		expect(quickAddLocation([{ id: 'A', isDefault: false }], {})).toBe('A');
		expect(quickAddLocation([], { param: 'L1' })).toBe('');
	});
});

describe('wear helpers', () => {
	it('knows the wear states', () => {
		expect(isWear('dirty')).toBe(true);
		expect(isWear('Dirty')).toBe(false);
		expect(isWear(undefined)).toBe(false);
	});

	it('writes the last worn date', () => {
		expect(lastWornText('2026-03-04')).toBe('Last worn Mar 4, 2026');
		expect(lastWornText(null)).toBeNull();
	});

	it('names a location', () => {
		expect(locationName(locations, 'L3')).toBe('Cabin');
		expect(locationName(locations, 'x')).toBe('Unknown location');
	});
});
