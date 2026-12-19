import { describe, expect, it } from 'vitest';
import type { CategorySections } from '../shared/types';
import {
	addUrl,
	addUrlFor,
	backCrumb,
	closetNav,
	initials,
	itemUrl,
	navSection,
	totalCount
} from './nav';

const categories: CategorySections[] = [
	{ category: 'tops', label: 'Tops', count: 3, sections: [] },
	{ category: 'shoes', label: 'Shoes', count: 2, sections: [] }
];

describe('closetNav', () => {
	it('gives one entry per category with its count and address', () => {
		expect(closetNav(categories)).toEqual([
			{ category: 'tops', label: 'Tops', count: 3, href: '/closet?category=tops' },
			{ category: 'shoes', label: 'Shoes', count: 2, href: '/closet?category=shoes' }
		]);
	});

	it('adds the counts', () => {
		expect(totalCount(categories)).toBe(5);
		expect(totalCount([])).toBe(0);
	});
});

describe('navSection', () => {
	it('maps each address to its sidebar entry', () => {
		expect(navSection('/')).toBe('overview');
		expect(navSection('/closet')).toBe('closet');
		expect(navSection('/items/01ABC')).toBe('closet');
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
	const at = (path: string) => addUrlFor(new URL(path, 'http://localhost'));

	it('gives the plain add link outside the closet', () => {
		expect(at('/')).toBe('/add');
		expect(at('/items/abc')).toBe('/add');
	});

	it('carries the category and the section of a closet address', () => {
		expect(at('/closet?category=tops&section=T-shirts&color=red')).toBe(
			'/add?category=tops&section=T-shirts'
		);
	});

	it('drops a section with no category and an unknown category', () => {
		expect(at('/closet?section=T-shirts')).toBe('/add');
		expect(at('/closet?category=hats&section=x')).toBe('/add');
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
