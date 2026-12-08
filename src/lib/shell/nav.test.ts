import { describe, expect, it } from 'vitest';
import type { CategorySections } from '../shared/types';
import { addUrl, closetNav, initials, itemUrl, navSection, totalCount } from './nav';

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
