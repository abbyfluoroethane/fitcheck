import { describe, expect, it } from 'vitest';
import type { Location } from '../shared/locations';
import { CATEGORIES, type CategorySections } from '../shared/types';
import {
	activeCategory,
	addUrl,
	addUrlFor,
	backCrumb,
	closetCounts,
	closetIsActive,
	closetNav,
	hereToast,
	initials,
	itemUrl,
	LAUNDRY_PATH,
	locationClosetUrl,
	navSection,
	navState,
	onlyLocation,
	openClosetId
} from './nav';

const location = (id: string, name: string, itemCount: number, isDefault = false): Location => ({
	id,
	name,
	sortOrder: 0,
	isDefault,
	archivedAt: null,
	createdAt: '2026-01-01T00:00:00.000Z',
	itemCount
});

const at = (path: string) => new URL(path, 'http://localhost');

const home = location('L1', 'Home', 5, true);
const cabin = location('L2', 'Cabin', 2);
const bin = location('L3', 'Storage bin', 0);

/** Three closets: Home has tops and shoes, Cabin has tops, the bin is empty. */
const three = (currentId: string | null = null) =>
	closetNav(
		[home, cabin, bin],
		{ L1: { tops: 3, shoes: 2, bottoms: 0 }, L2: { tops: 2 }, L3: {} },
		currentId
	);

describe('closetNav', () => {
	it('gives one location the plain addresses and every category', () => {
		const [closet, ...rest] = closetNav([home], { L1: { tops: 3, shoes: 2 } }, 'L1');
		expect(rest).toEqual([]);
		expect(closet).toMatchObject({ id: 'L1', name: 'Home', count: 5, href: '/closet' });
		expect(closet.categories.map((entry) => entry.category)).toEqual([...CATEGORIES]);
		expect(closet.categories.find((entry) => entry.category === 'tops')).toEqual({
			category: 'tops',
			label: 'Tops',
			count: 3,
			href: '/closet?category=tops'
		});
		expect(closet.categories.find((entry) => entry.category === 'bottoms')?.count).toBe(0);
		expect(closet.categories.every((entry) => !entry.href.includes('location'))).toBe(true);
	});

	it('shows no marker with one location, even when it is the current one', () => {
		expect(closetNav([home], {}, 'L1')[0].isHere).toBe(false);
	});

	it('names the location in the addresses of two or more, in their order', () => {
		const closets = three();
		expect(closets.map((closet) => [closet.name, closet.count, closet.href])).toEqual([
			['Home', 5, '/closet?location=L1'],
			['Cabin', 2, '/closet?location=L2'],
			['Storage bin', 0, '/closet?location=L3']
		]);
		expect(closets[0].categories).toEqual([
			{ category: 'tops', label: 'Tops', count: 3, href: '/closet?category=tops&location=L1' },
			{ category: 'shoes', label: 'Shoes', count: 2, href: '/closet?category=shoes&location=L1' }
		]);
	});

	it('hides the categories with no items when there are two or more locations', () => {
		const closets = three();
		expect(closets[1].categories.map((entry) => entry.category)).toEqual(['tops']);
		expect(closets[2].categories).toEqual([]);
	});

	it('marks the current location and the default one', () => {
		expect(three('L2').map((closet) => closet.isHere)).toEqual([false, true, false]);
		expect(three().map((closet) => closet.isHere)).toEqual([false, false, false]);
		expect(three('gone').some((closet) => closet.isHere)).toBe(false);
		expect(three().map((closet) => closet.isDefault)).toEqual([true, false, false]);
	});

	it('adds the category counts when the location has no item count', () => {
		const bare: Location = { ...home, itemCount: undefined };
		expect(closetNav([bare, cabin], { L1: { tops: 3, shoes: 2 } })[0].count).toBe(5);
	});
});

describe('closetCounts', () => {
	const sections: CategorySections[] = [
		{ category: 'tops', label: 'Tops', count: 5, sections: [] },
		{ category: 'bottoms', label: 'Bottoms', count: 0, sections: [] },
		{ category: 'shoes', label: 'Shoes', count: 2, sections: [] }
	];

	it('gives one location the counts of the sections, with no query', async () => {
		const asked: unknown[] = [];
		const counts = await closetCounts([home], sections, (filters) => {
			asked.push(filters);
			return Promise.resolve(0);
		});
		expect(counts).toEqual({ L1: { tops: 5, bottoms: 0, shoes: 2 } });
		expect(asked).toEqual([]);
	});

	it('counts each category that has items in each location that has items', async () => {
		const asked: string[] = [];
		const stored: Record<string, number> = { 'L1 tops': 3, 'L1 shoes': 2, 'L2 tops': 2 };
		const counts = await closetCounts([home, cabin, bin], sections, ({ locationId, category }) => {
			asked.push(`${locationId} ${category}`);
			return Promise.resolve(stored[`${locationId} ${category}`] ?? 0);
		});
		expect(counts).toEqual({ L1: { tops: 3, shoes: 2 }, L2: { tops: 2, shoes: 0 }, L3: {} });
		expect(asked.sort()).toEqual(['L1 shoes', 'L1 tops', 'L2 shoes', 'L2 tops']);
	});
});

describe('navState', () => {
	it('gives every closet address and every item to the one closet', () => {
		const one = closetNav([home], {});
		expect(navState(one, at('/closet'))).toEqual({
			section: 'closet',
			closetId: 'L1',
			category: null
		});
		expect(navState(one, at('/closet?category=tops')).category).toBe('tops');
		expect(navState(one, at('/closet?location=L9&category=tops'))).toEqual({
			section: 'closet',
			closetId: 'L1',
			category: 'tops'
		});
		expect(navState(one, at('/items/01ABC'))).toEqual({
			section: 'closet',
			closetId: 'L1',
			category: null
		});
	});

	it('finds the closet of an address that names exactly one location', () => {
		expect(navState(three(), at('/closet?location=L2'))).toEqual({
			section: 'closet',
			closetId: 'L2',
			category: null
		});
		expect(navState(three(), at('/closet?category=shoes&location=L1'))).toEqual({
			section: 'closet',
			closetId: 'L1',
			category: 'shoes'
		});
	});

	it('finds no closet on the closet of every location', () => {
		const none = { section: 'closet', closetId: null, category: null };
		expect(navState(three(), at('/closet'))).toEqual(none);
		expect(navState(three(), at('/closet?category=tops'))).toEqual(none);
		expect(navState(three(), at('/closet?location=L1&location=L2'))).toEqual(none);
		expect(navState(three(), at('/closet?location=gone'))).toEqual(none);
	});

	it('gives an item to the closet of its location', () => {
		expect(navState(three(), at('/items/01ABC'), 'L2')).toEqual({
			section: 'closet',
			closetId: 'L2',
			category: null
		});
		expect(navState(three(), at('/items/01ABC?category=tops'), 'L2').category).toBeNull();
		expect(navState(three(), at('/items/01ABC')).closetId).toBeNull();
		expect(navState(three(), at('/items/01ABC'), 'gone').closetId).toBeNull();
	});

	it('finds no closet on another screen', () => {
		expect(navState(three(), at('/laundry?location=L1'), 'L1')).toEqual({
			section: 'laundry',
			closetId: null,
			category: null
		});
		expect(navState(three(), at('/')).section).toBe('overview');
	});
});

describe('openClosetId', () => {
	const open = (closets: ReturnType<typeof three>, path: string) =>
		openClosetId(closets, navState(closets, at(path)));

	it('opens the closet that the screen shows', () => {
		expect(open(three('L1'), '/closet?location=L2')).toBe('L2');
		expect(open(three('L1'), '/closet?category=tops&location=L3')).toBe('L3');
	});

	it('opens the closet where the owner is on a screen that shows none', () => {
		expect(open(three('L2'), '/')).toBe('L2');
		expect(open(three('L2'), '/closet')).toBe('L2');
		expect(open(three('L2'), '/laundry')).toBe('L2');
	});

	it('opens the default closet when the owner is nowhere', () => {
		expect(open(three(), '/')).toBe('L1');
		expect(open(three(), '/closet?location=L1&location=L2')).toBe('L1');
	});

	it('opens the one closet of a user with one location', () => {
		const one = closetNav([home], {});
		expect(open(one, '/')).toBe('L1');
		expect(open(one, '/settings')).toBe('L1');
		expect(openClosetId([], { closetId: null })).toBeNull();
	});
});

describe('active rows', () => {
	const [first, second] = three();

	it('marks the closet on its own address and no category', () => {
		const state = navState(three(), at('/closet?location=L1'));
		expect(closetIsActive(first, state)).toBe(true);
		expect(closetIsActive(second, state)).toBe(false);
		expect(activeCategory(first, state)).toBeNull();
	});

	it('marks the category of the closet that the screen shows, and not the closet', () => {
		const state = navState(three(), at('/closet?category=tops&location=L1'));
		expect(closetIsActive(first, state)).toBe(false);
		expect(activeCategory(first, state)).toBe('tops');
		expect(activeCategory(second, state)).toBeNull();
	});

	it('marks the closet when it does not list the category', () => {
		const state = navState(three(), at('/closet?category=shoes&location=L2'));
		expect(closetIsActive(second, state)).toBe(true);
	});

	it('marks nothing on the closet of every location', () => {
		const state = navState(three(), at('/closet?category=tops'));
		expect(closetIsActive(first, state)).toBe(false);
		expect(activeCategory(first, state)).toBeNull();
	});

	it('marks the one closet of a user with one location as before', () => {
		const [closet] = closetNav([home], { L1: { tops: 3 } });
		expect(closetIsActive(closet, navState([closet], at('/closet')))).toBe(true);
		expect(closetIsActive(closet, navState([closet], at('/items/01ABC')))).toBe(true);
		expect(closetIsActive(closet, navState([closet], at('/closet?category=outerwear')))).toBe(
			false
		);
		expect(activeCategory(closet, navState([closet], at('/closet?category=outerwear')))).toBe(
			'outerwear'
		);
		expect(closetIsActive(closet, navState([closet], at('/')))).toBe(false);
	});
});

describe('here', () => {
	it('says where the owner is after a change', () => {
		expect(hereToast('Cabin', true)).toBe('You are at Cabin');
		expect(hereToast('Cabin', false)).toBe('You are not at Cabin');
	});
});

describe('navSection', () => {
	it('maps each address to its sidebar entry', () => {
		expect(navSection('/')).toBe('overview');
		expect(navSection('/closet')).toBe('closet');
		expect(navSection('/items/01ABC')).toBe('closet');
		expect(navSection('/laundry')).toBe('laundry');
		expect(navSection('/add')).toBe('add');
		expect(navSection('/settings')).toBe('settings');
		expect(navSection('/profile')).toBe('profile');
		expect(navSection('/setup')).toBeNull();
	});
});

describe('addresses', () => {
	it('makes the item address', () => {
		expect(itemUrl('01ABC')).toBe('/items/01ABC');
	});

	it('makes the quick add address with its first choices', () => {
		expect(addUrl()).toBe('/add');
		expect(addUrl({ category: 'shoes', section: 'Boots' })).toBe(
			'/add?category=shoes&section=Boots'
		);
	});
});

describe('initials', () => {
	it('takes the first and the last word', () => {
		expect(initials('Dev user')).toBe('DU');
		expect(initials('abby')).toBe('A');
		expect(initials('Ana Maria Lopez')).toBe('AL');
		expect(initials('  ')).toBe('?');
	});
});

describe('addUrlFor', () => {
	const add = (path: string) => addUrlFor(at(path));

	it('gives the plain add link outside the closet', () => {
		expect(add('/')).toBe('/add');
		expect(add('/items/abc')).toBe('/add');
	});

	it('carries the category and the section of a closet address', () => {
		expect(add('/closet?category=tops&section=T-shirts&color=red')).toBe(
			'/add?category=tops&section=T-shirts'
		);
	});

	it('carries the location when the closet shows exactly one', () => {
		expect(add('/closet?location=L1&category=tops')).toBe('/add?category=tops&location=L1');
		expect(add('/closet?location=L1&location=L2')).toBe('/add');
		expect(add('/closet?location=L1&location=L1')).toBe('/add?location=L1');
		expect(add('/items/x?location=L1')).toBe('/add');
	});

	it('drops a section with no category and an unknown category', () => {
		expect(add('/closet?section=T-shirts')).toBe('/add');
		expect(add('/closet?category=hats&section=x')).toBe('/add');
	});
});

describe('backCrumb', () => {
	it('gives the nearest parent with an address', () => {
		expect(
			backCrumb([
				{ label: 'Closet', href: '/closet' },
				{ label: 'Tops', href: '/closet?category=tops' },
				{ label: 'White tee' }
			])
		).toEqual({ label: 'Tops', href: '/closet?category=tops' });
	});

	it('skips a parent with no address', () => {
		expect(
			backCrumb([{ label: 'Closet', href: '/closet' }, { label: 'Tops' }, { label: 'Tee' }])
		).toEqual({ label: 'Closet', href: '/closet' });
	});

	it('gives null on a top-level screen', () => {
		expect(backCrumb([{ label: 'Overview' }])).toBeNull();
		expect(backCrumb([])).toBeNull();
	});
});

describe('locations', () => {
	it('makes the closet address of one location', () => {
		expect(locationClosetUrl('L1')).toBe('/closet?location=L1');
		expect(LAUNDRY_PATH).toBe('/laundry');
	});

	it('finds the one location of a closet address', () => {
		expect(onlyLocation(new URLSearchParams('location=L1'))).toBe('L1');
		expect(onlyLocation(new URLSearchParams(''))).toBeNull();
		expect(onlyLocation(new URLSearchParams('location=L1&location=L2'))).toBeNull();
		expect(onlyLocation(new URLSearchParams('location='))).toBeNull();
	});
});
