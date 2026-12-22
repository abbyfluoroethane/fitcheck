import { describe, expect, it } from 'vitest';
import {
	compareLocations,
	findLocation,
	locationNameSchema,
	locationNamesText,
	nameTaken
} from './locations';
import { findWear, setsLastWorn, WEAR_LABELS, WEAR_STATES } from './wear';

const list = [
	{ id: '01B', name: 'Storage bin', sortOrder: 1 },
	{ id: '01A', name: 'Closet', sortOrder: 0 },
	{ id: 'closet', name: 'Cabin', sortOrder: 2 }
];

describe('findLocation', () => {
	it('finds by id, or by name ignoring case and spaces', () => {
		expect(findLocation(list, '01B')?.name).toBe('Storage bin');
		expect(findLocation(list, '  storage BIN ')?.id).toBe('01B');
		expect(findLocation(list, 'nope')).toBeUndefined();
	});

	it('lets an id match win over a name match', () => {
		expect(findLocation(list, 'closet')?.name).toBe('Cabin');
		expect(findLocation(list, 'Closet')?.name).toBe('Closet');
	});
});

describe('location names', () => {
	it('trims a name and keeps it to 1 to 60 characters', () => {
		expect(locationNameSchema.parse('  Dresser ')).toBe('Dresser');
		expect(locationNameSchema.safeParse('  ').success).toBe(false);
		expect(locationNameSchema.safeParse('x'.repeat(61)).success).toBe(false);
	});

	it('finds a taken name ignoring case, except its own', () => {
		expect(nameTaken(list, 'CLOSET')).toBe(true);
		expect(nameTaken(list, 'closet', '01A')).toBe(false);
		expect(nameTaken(list, 'Dresser')).toBe(false);
	});

	it('sorts by order and lists the names', () => {
		const sorted = [...list].sort(compareLocations);
		expect(locationNamesText(sorted)).toBe('Closet, Storage bin, Cabin');
	});
});

describe('wear', () => {
	it('has three states with labels, and only clean keeps the date', () => {
		expect(WEAR_STATES.map((wear) => WEAR_LABELS[wear])).toEqual(['Clean', 'Worn', 'Dirty']);
		expect(WEAR_STATES.filter(setsLastWorn)).toEqual(['worn', 'dirty']);
		expect(findWear(' DIRTY ')).toBe('dirty');
		expect(findWear('muddy')).toBeUndefined();
	});
});
