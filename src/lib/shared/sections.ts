import type { Category } from './types';

/**
 * The default sections of each category, in display order. A section is free text on the item,
 * so a user can add a new one. There is no section table.
 */
export const DEFAULT_SECTIONS: Record<Category, readonly string[]> = {
	tops: [
		'T-shirts',
		'Tank tops and camis',
		'Long sleeves and turtlenecks',
		'Blouses and button-ups',
		'Sweaters and cardigans',
		'Hoodies and sweatshirts'
	],
	bottoms: ['Pants and trousers', 'Jeans', 'Leggings', 'Sweatpants and joggers', 'Shorts'],
	dresses_skirts: ['Skirts', 'Dresses'],
	outerwear: ['Coats', 'Jackets', 'Blazers and vests'],
	shoes: ['Sneakers', 'Boots', 'Heels', 'Flats and Mary Janes', 'Sandals and slippers'],
	underwear: ['Bras', 'Underwear', 'Shapewear and slips', 'Socks', 'Tights and hosiery'],
	sleep_lounge: ['Pajamas', 'Loungewear', 'Robes'],
	accessories: ['Bags', 'Belts', 'Hats', 'Scarves and gloves', 'Jewelry', 'Sunglasses']
};

/** True when `section` is a default section of `category`. The match ignores case. */
export function isDefaultSection(category: Category, section: string): boolean {
	const wanted = section.trim().toLowerCase();
	return DEFAULT_SECTIONS[category].some((name) => name.toLowerCase() === wanted);
}

/**
 * Gives the default spelling of a section when one matches (ignore case). Otherwise gives the
 * trimmed input. Use it before a write, so "leggings" and "Leggings" stay one section.
 */
export function canonicalSection(category: Category, section: string): string {
	const wanted = section.trim().toLowerCase();
	return DEFAULT_SECTIONS[category].find((name) => name.toLowerCase() === wanted) ?? section.trim();
}
