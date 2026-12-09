// The color palette. An item's color and second color are one of these keys, or empty when not
// set. The web UI shows a swatch per key: the basic colors, and a row of denim washes for jeans
// and other denim. Client and server.

export const COLORS = [
	'black',
	'white',
	'gray',
	'cream',
	'beige',
	'brown',
	'red',
	'burgundy',
	'pink',
	'orange',
	'yellow',
	'green',
	'blue',
	'navy',
	'purple',
	'multicolor'
] as const;

/** Denim washes. The swatch row shows for denim items (isDenim). */
export const DENIM_COLORS = [
	'denim_raw',
	'denim_dark',
	'denim_medium',
	'denim_light',
	'denim_bleached',
	'denim_black',
	'denim_gray'
] as const;

/** Every stored color key. */
export const ALL_COLORS = [...COLORS, ...DENIM_COLORS] as const;
export type BasicColor = (typeof COLORS)[number];
export type Color = (typeof ALL_COLORS)[number];

export const COLOR_LABELS: Record<Color, string> = {
	black: 'Black',
	white: 'White',
	gray: 'Gray',
	cream: 'Cream',
	beige: 'Beige',
	brown: 'Brown',
	red: 'Red',
	burgundy: 'Burgundy',
	pink: 'Pink',
	orange: 'Orange',
	yellow: 'Yellow',
	green: 'Green',
	blue: 'Blue',
	navy: 'Navy',
	purple: 'Purple',
	multicolor: 'Multicolor',
	denim_raw: 'Raw denim',
	denim_dark: 'Dark wash',
	denim_medium: 'Medium wash',
	denim_light: 'Light wash',
	denim_bleached: 'Bleached',
	denim_black: 'Black wash',
	denim_gray: 'Gray wash'
};

/** The CSS background of each swatch. */
export const COLOR_SWATCHES: Record<Color, string> = {
	black: '#1c1c1c',
	white: '#ffffff',
	gray: '#9a9a9a',
	cream: '#f3ead3',
	beige: '#d6bf98',
	brown: '#7a4f2e',
	red: '#d02f2f',
	burgundy: '#7a1f33',
	pink: '#f2a0bd',
	orange: '#f08a24',
	yellow: '#f5d33f',
	green: '#3f8f4a',
	blue: '#3d7fd9',
	navy: '#1f2f5c',
	purple: '#7d4fb3',
	multicolor: 'conic-gradient(#d02f2f, #f5d33f, #3f8f4a, #3d7fd9, #7d4fb3, #d02f2f)',
	// Faded toward the edge, like worn denim.
	denim_raw: 'radial-gradient(circle at 35% 35%, #2b3a63, #172240)',
	denim_dark: 'radial-gradient(circle at 35% 35%, #3f5684, #263759)',
	denim_medium: 'radial-gradient(circle at 35% 35%, #7b98c2, #4c6893)',
	denim_light: 'radial-gradient(circle at 35% 35%, #b7cbe3, #86a3c6)',
	denim_bleached: 'radial-gradient(circle at 35% 35%, #e1eaf3, #b9cbdf)',
	denim_black: 'radial-gradient(circle at 35% 35%, #4a4a50, #222226)',
	denim_gray: 'radial-gradient(circle at 35% 35%, #9a9ca3, #6b6e76)'
};

export function isColor(value: unknown): value is Color {
	return typeof value === 'string' && (ALL_COLORS as readonly string[]).includes(value);
}

export function isDenimColor(value: unknown): boolean {
	return typeof value === 'string' && (DENIM_COLORS as readonly string[]).includes(value);
}

/** True when the section or the name says denim, so the form shows the wash swatches. */
export function isDenim(section: string, name: string): boolean {
	return /\b(jeans?|denim|chambray)\b/i.test(`${section} ${name}`);
}

/** The label of a stored color. An unknown value shows as it is. */
export function colorLabel(value: string): string {
	return isColor(value) ? COLOR_LABELS[value] : value;
}

/** Other words for a palette color, for imported text. */
const SYNONYMS: Record<string, Color> = {
	grey: 'gray',
	charcoal: 'gray',
	silver: 'gray',
	ivory: 'cream',
	'off-white': 'cream',
	'off white': 'cream',
	tan: 'beige',
	khaki: 'beige',
	camel: 'beige',
	nude: 'beige',
	gold: 'yellow',
	mustard: 'yellow',
	maroon: 'burgundy',
	wine: 'burgundy',
	oxblood: 'burgundy',
	rose: 'pink',
	blush: 'pink',
	coral: 'orange',
	rust: 'orange',
	olive: 'green',
	sage: 'green',
	denim: 'denim_medium',
	indigo: 'denim_dark',
	'raw denim': 'denim_raw',
	'dark wash': 'denim_dark',
	'medium wash': 'denim_medium',
	'light wash': 'denim_light',
	'black wash': 'denim_black',
	'gray wash': 'denim_gray',
	'grey wash': 'denim_gray',
	bleached: 'denim_bleached',
	'light blue': 'blue',
	teal: 'blue',
	lavender: 'purple',
	lilac: 'purple',
	plum: 'purple',
	multi: 'multicolor',
	print: 'multicolor',
	pattern: 'multicolor',
	floral: 'multicolor',
	striped: 'multicolor'
};

/** The palette color that free text names, or null. "Grey" gives gray, "olive" gives green. */
export function colorFromText(text: string | null | undefined): Color | null {
	const value = (text ?? '').trim().toLowerCase();
	if (!value) return null;
	if (isColor(value)) return value;
	return SYNONYMS[value] ?? null;
}
