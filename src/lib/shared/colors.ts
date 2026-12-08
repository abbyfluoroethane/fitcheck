// The color palette. An item's color and second color are one of these keys, or empty when not
// set. The web UI shows a swatch per key. Client and server.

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
export type Color = (typeof COLORS)[number];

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
	multicolor: 'Multicolor'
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
	multicolor: 'conic-gradient(#d02f2f, #f5d33f, #3f8f4a, #3d7fd9, #7d4fb3, #d02f2f)'
};

export function isColor(value: unknown): value is Color {
	return typeof value === 'string' && (COLORS as readonly string[]).includes(value);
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
	denim: 'blue',
	indigo: 'blue',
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
