// Picks a fluorokit tile color for an item with no photo. The item color decides when the
// text names a known color. Otherwise the name decides, so the same item keeps the same color.

const TILE_COLORS = [
	'rosewater',
	'flamingo',
	'pink',
	'mauve',
	'red',
	'maroon',
	'peach',
	'yellow',
	'green',
	'teal',
	'sky',
	'sapphire',
	'blue',
	'lavender'
] as const;

const KEYWORDS: Array<[RegExp, (typeof TILE_COLORS)[number]]> = [
	[/\b(pink|blush|fuchsia|magenta)\b/i, 'pink'],
	[/\b(red|burgundy|wine|crimson)\b/i, 'red'],
	[/\b(maroon|brown|rust)\b/i, 'maroon'],
	[/\b(orange|peach|coral)\b/i, 'peach'],
	[/\b(yellow|mustard|gold)\b/i, 'yellow'],
	[/\b(green|olive|sage|mint)\b/i, 'green'],
	[/\b(teal|turquoise|aqua)\b/i, 'teal'],
	[/\b(sky|light blue)\b/i, 'sky'],
	[/\b(blue|navy|denim|indigo)\b/i, 'blue'],
	[/\b(purple|violet|plum)\b/i, 'mauve'],
	[/\b(lavender|lilac)\b/i, 'lavender'],
	[/\b(beige|tan|cream|ivory|nude)\b/i, 'rosewater']
];

export type TileColor = (typeof TILE_COLORS)[number];

export function tileColorFor(name: string, color: string): TileColor {
	for (const [pattern, tile] of KEYWORDS) if (pattern.test(color)) return tile;
	let hash = 0;
	for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return TILE_COLORS[hash % TILE_COLORS.length];
}
