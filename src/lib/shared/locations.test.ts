import { describe, expect, it } from 'vitest';
import {
	compareLocations,
	findLocation,
	locationNameSchema,
	locationNamesText,
	nameTaken
} from './locations';
import {
	bulkUpdateSchema,
	itemCreateSchema,
	itemFiltersSchema,
	itemUpdateSchema,
	variantCreateSchema
} from './types';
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
	it('has two states with labels, and only dirty sets the date', () => {
		expect(WEAR_STATES.map((wear) => WEAR_LABELS[wear])).toEqual(['Clean', 'Dirty']);
		expect(WEAR_STATES.filter(setsLastWorn)).toEqual(['dirty']);
		expect(findWear(' DIRTY ')).toBe('dirty');
		expect(findWear('clean')).toBe('clean');
		expect(findWear('muddy')).toBeUndefined();
	});

	it('takes "worn" as another word for dirty', () => {
		expect(findWear('worn')).toBe('dirty');
		expect(findWear(' Worn ')).toBe('dirty');
	});
});

describe('wear in the schemas', () => {
	const base = { category: 'tops', section: 'T-shirts', name: 'Tee' };

	it('reads "worn" as dirty in every wear input', () => {
		expect(itemCreateSchema.parse({ ...base, wear: 'worn' }).wear).toBe('dirty');
		expect(itemUpdateSchema.parse({ wear: ' Worn ' }).wear).toBe('dirty');
		expect(variantCreateSchema.parse({ wear: 'WORN' }).wear).toBe('dirty');
		expect(bulkUpdateSchema.parse({ wear: 'worn' }).wear).toBe('dirty');
		expect(itemFiltersSchema.parse({ wear: 'worn' }).wear).toEqual(['dirty']);
		expect(itemFiltersSchema.parse({ wear: ['worn', 'dirty', 'clean'] }).wear).toEqual([
			'dirty',
			'clean'
		]);
	});

	it('takes clean and dirty, ignoring case, and refuses other words', () => {
		expect(itemCreateSchema.parse({ ...base, wear: 'Clean' }).wear).toBe('clean');
		expect(itemUpdateSchema.parse({ wear: 'dirty' }).wear).toBe('dirty');
		expect(itemCreateSchema.parse(base).wear).toBeUndefined();
		expect(itemUpdateSchema.safeParse({ wear: 'muddy' }).success).toBe(false);
		expect(itemFiltersSchema.safeParse({ wear: ['clean', 'muddy'] }).success).toBe(false);
	});
});
