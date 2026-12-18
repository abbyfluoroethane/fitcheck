// The contact sheet: one JPEG grid of photos with a numbered label under each photo.
// Claude looks at this image to compare clothes, so the labels must stay readable after a
// vision model scales the image down.
//
// Text needs a font on the server. The SVG asks for the generic family sans-serif, and
// fontconfig picks the font. The Docker image installs fonts-dejavu-core for this.

import sharp from 'sharp';

/** Side of the square photo area of a cell, in px. */
export const CELL_SIZE = 300;
/** Height of the label strip under each photo, in px. Room for two lines. */
export const LABEL_HEIGHT = 58;
/** Space between cells and around the grid, in px. */
export const GAP = 8;
export const FONT_SIZE = 20;
const LINE_HEIGHT = 24;
/** Space between the cell edge and the label text, in px. */
const TEXT_INSET = 10;
/** Width that one line of label text can use, in px. */
export const LABEL_TEXT_WIDTH = CELL_SIZE - 2 * TEXT_INSET;
const JPEG_QUALITY = 80;

const SHEET_BACKGROUND = '#1e1e2e';
// The light tile color of the UI (TILE_LIGHT in studio.ts).
const PHOTO_BACKGROUND = '#f3f1f7';
const LABEL_COLOR = '#ffffff';
const PLACEHOLDER_BACKGROUND = '#45475a';
const PLACEHOLDER_TEXT = '#bac2de';
const ELLIPSIS = '…';

/** Columns for a count of entries: up to 4 in one row, then 4 columns up to 12, then 5. */
export function columnsFor(count: number): number {
	if (count <= 4) return count;
	if (count <= 12) return 4;
	return 5;
}

/** Width and height of a sheet in px. */
export function sheetSize(columns: number, rows: number): { width: number; height: number } {
	return {
		width: GAP + columns * (CELL_SIZE + GAP),
		height: GAP + rows * (CELL_SIZE + LABEL_HEIGHT + GAP)
	};
}

/** Escapes text for SVG and for Pango markup. */
export function escapeXml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Makes a name safe for one label: no control characters, single spaces. */
export function cleanName(name: string): string {
	return (
		name
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u001f\u007f]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
	);
}

/** One label in two lines. The first line starts with the position number. */
export interface LabelLines {
	/** For example "3." */
	number: string;
	/** The text after the number on line 1. */
	first: string;
	/** Line 2. Empty when the name fits on line 1. */
	second: string;
}

/**
 * Measures the width of one line in px. `bold` is the bold part at the start of the line
 * (the position number), `text` is the regular part after it.
 */
export type MeasureLine = (bold: string, text: string) => Promise<number>;

/** Measures text with Pango, which uses the same fontconfig fonts as the SVG renderer. */
export function createPangoMeasure(): MeasureLine {
	const cache = new Map<string, Promise<number>>();
	return (bold, text) => {
		const key = `${bold}\u0000${text}`;
		let width = cache.get(key);
		if (!width) {
			const markup = (bold ? `<b>${escapeXml(bold)}</b>` : '') + escapeXml(text);
			width = markup
				? sharp({ text: { text: markup, font: `sans-serif ${FONT_SIZE}`, dpi: 72 } })
						.toBuffer({ resolveWithObject: true })
						.then(({ info }) => info.width)
				: Promise.resolve(0);
			cache.set(key, width);
		}
		return width;
	};
}

/** The longest start of `chars` (at least `min` characters) for which `fits` is true. */
async function longestFit(
	chars: string[],
	min: number,
	fits: (count: number) => Promise<boolean>
): Promise<number> {
	let low = min;
	let high = chars.length;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (await fits(middle)) low = middle;
		else high = middle - 1;
	}
	return low;
}

/**
 * Splits a label into two lines that fit `maxWidth`. Line 1 is the number and as many whole
 * words as fit. Line 2 is the rest, cut with an ellipsis when it is too long.
 */
export async function fitLabel(
	position: number,
	name: string,
	maxWidth: number,
	measure: MeasureLine
): Promise<LabelLines> {
	const number = `${position}.`;
	const words = cleanName(name).split(' ').filter(Boolean);
	const firstFits = async (text: string) => (await measure(number, ` ${text}`)) <= maxWidth;

	let taken = 0;
	while (taken < words.length && (await firstFits(words.slice(0, taken + 1).join(' ')))) taken++;

	let first = words.slice(0, taken).join(' ');
	let rest = words.slice(taken).join(' ');
	if (taken === 0 && words.length > 0) {
		// The first word alone is too wide. Break it inside the word.
		const chars = Array.from(rest);
		const count = await longestFit(chars, 0, (n) => firstFits(chars.slice(0, n).join('')));
		first = chars.slice(0, count).join('');
		rest = chars.slice(count).join('');
	}

	let second = rest;
	if (second && (await measure('', second)) > maxWidth) {
		const chars = Array.from(second);
		const count = await longestFit(
			chars,
			0,
			async (n) => (await measure('', chars.slice(0, n).join('').trimEnd() + ELLIPSIS)) <= maxWidth
		);
		second = chars.slice(0, count).join('').trimEnd() + ELLIPSIS;
	}
	return { number, first, second };
}

/** One cell to draw. */
export interface SheetCellInput {
	position: number;
	name: string;
	/** The image of the cell, in any format sharp reads. Null draws a placeholder. */
	image: Buffer | null;
}

/** Draws the sheet. `cells` are in position order. */
export async function renderContactSheet(
	cells: readonly SheetCellInput[],
	columns: number,
	measure: MeasureLine = createPangoMeasure()
): Promise<Buffer> {
	const rows = Math.ceil(cells.length / columns);
	const { width, height } = sheetSize(columns, rows);

	const origin = (index: number) => ({
		left: GAP + (index % columns) * (CELL_SIZE + GAP),
		top: GAP + Math.floor(index / columns) * (CELL_SIZE + LABEL_HEIGHT + GAP)
	});

	const photos = await Promise.all(
		cells.map(async (cell, index) => {
			if (!cell.image) return null;
			// Contain, not cover: Claude must see the whole garment and its true shape.
			const input = await sharp(cell.image)
				.resize(CELL_SIZE, CELL_SIZE, { fit: 'contain', background: PHOTO_BACKGROUND })
				.flatten({ background: PHOTO_BACKGROUND })
				.toBuffer();
			return { input, ...origin(index) };
		})
	);

	const labels = await Promise.all(
		cells.map((cell) => fitLabel(cell.position, cell.name, LABEL_TEXT_WIDTH, measure))
	);

	const parts: string[] = [];
	cells.forEach((cell, index) => {
		const { left, top } = origin(index);
		if (!cell.image) {
			parts.push(
				`<rect x="${left}" y="${top}" width="${CELL_SIZE}" height="${CELL_SIZE}" fill="${PLACEHOLDER_BACKGROUND}"/>`,
				`<text x="${left + CELL_SIZE / 2}" y="${top + CELL_SIZE / 2 + 8}" text-anchor="middle" font-family="sans-serif" font-size="24" fill="${PLACEHOLDER_TEXT}">no photo</text>`
			);
		}
		const label = labels[index];
		const x = left + TEXT_INSET;
		const y = top + CELL_SIZE + 4 + LINE_HEIGHT - 5;
		parts.push(
			`<text x="${x}" y="${y}" font-family="sans-serif" font-size="${FONT_SIZE}" fill="${LABEL_COLOR}">` +
				`<tspan font-weight="bold">${escapeXml(label.number)}</tspan> ${escapeXml(label.first)}</text>`
		);
		if (label.second) {
			parts.push(
				`<text x="${x}" y="${y + LINE_HEIGHT}" font-family="sans-serif" font-size="${FONT_SIZE}" fill="${LABEL_COLOR}">${escapeXml(label.second)}</text>`
			);
		}
	});
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${parts.join('')}</svg>`;

	return sharp({ create: { width, height, channels: 3, background: SHEET_BACKGROUND } })
		.composite([
			...photos.filter((photo) => photo !== null),
			{ input: Buffer.from(svg), left: 0, top: 0 }
		])
		.jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
		.toBuffer();
}
