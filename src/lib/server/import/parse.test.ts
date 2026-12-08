import { describe, expect, it } from 'vitest';
import { OUTLINE_EXPORT } from './fixture';
import { ParseError, cleanCell, parseStatus, parseWardrobeMarkdown, splitColor } from './parse';

const table = (header: string, ...rows: string[]) =>
	['## Tops', '', header, header.replace(/[^|]/g, '-'), ...rows].join('\n');

describe('parseWardrobeMarkdown: Outline export', () => {
	it('reads sections and rows, and skips empty placeholder rows', () => {
		const { rows, warnings } = parseWardrobeMarkdown(OUTLINE_EXPORT);
		expect(warnings).toEqual([]);
		expect(rows.map((r) => [r.section, r.name])).toEqual([
			['Leggings', 'Fleece-lined leggings'],
			['Leggings', 'Printed leggings'],
			['Jeans', 'Straight jeans']
		]);
		expect(rows[0]).toMatchObject({
			line: 5,
			color: 'black',
			colorSecondary: null,
			fit: 'Snug, high waist',
			status: 'love',
			notes: 'Winter only'
		});
		expect(rows[1]).toMatchObject({
			color: 'blue',
			colorSecondary: 'white',
			status: 'rarely',
			notes: ''
		});
	});

	it('uses the default status for a blank cell and gives null for a blank fit', () => {
		const { rows } = parseWardrobeMarkdown(OUTLINE_EXPORT);
		expect(rows[2]).toMatchObject({ status: 'ok', fit: 'Relaxed' });
		const blankFit = parseWardrobeMarkdown(table('| Item | Fit |', '| Tee |  |')).rows[0];
		expect(blankFit.fit).toBeNull();
	});

	it('reads Windows line ends', () => {
		const { rows } = parseWardrobeMarkdown(OUTLINE_EXPORT.replace(/\n/g, '\r\n'));
		expect(rows).toHaveLength(3);
		expect(rows[0].notes).toBe('Winter only');
	});
});

describe('parseWardrobeMarkdown: columns', () => {
	it('accepts columns in another order, with any case', () => {
		const { rows } = parseWardrobeMarkdown(
			table('| NOTES | status | item | Color |', '| warm | donate | Tee | Red |')
		);
		expect(rows[0]).toMatchObject({ name: 'Tee', color: 'red', status: 'donate', notes: 'warm' });
	});

	it('accepts a missing optional column', () => {
		const { rows, warnings } = parseWardrobeMarkdown(table('| Item |', '| Tee |'));
		expect(warnings).toEqual([]);
		expect(rows[0]).toMatchObject({ name: 'Tee', color: '', fit: null, status: 'ok', notes: '' });
	});

	it('warns one time for an unknown column and skips it', () => {
		const text = [
			table('| Item | Brand |', '| Tee | Uniqlo |'),
			'',
			'## Other',
			'',
			'| Item | Brand |',
			'| --- | --- |',
			'| Top | Gap |'
		].join('\n');
		const { rows, warnings } = parseWardrobeMarkdown(text);
		expect(rows).toHaveLength(2);
		expect(warnings).toHaveLength(1);
		expect(warnings[0].message).toContain('brand');
	});

	it('throws when the table has no Item column', () => {
		expect(() => parseWardrobeMarkdown(table('| Color |', '| Red |'))).toThrow(ParseError);
	});

	it('fills missing cells in a short row', () => {
		const { rows } = parseWardrobeMarkdown(table('| Item | Color | Notes |', '| Tee | Red |'));
		expect(rows[0]).toMatchObject({ color: 'red', notes: '' });
	});

	it('keeps a color that is not in the palette in the notes, with a warning', () => {
		const { rows, warnings } = parseWardrobeMarkdown(
			table('| Item | Color | Notes |', '| Tee | Seafoam / grey | soft |')
		);
		expect(rows[0]).toMatchObject({
			color: '',
			colorSecondary: 'gray',
			notes: 'soft\nColor was: Seafoam'
		});
		expect(warnings).toEqual([
			{ line: 5, message: 'Color was: Seafoam. Not in the palette: kept in the notes' }
		]);
	});
});

describe('color split', () => {
	it.each([
		['Blue / white', 'Blue', 'white'],
		['Black, grey', 'Black', 'grey'],
		['Black and white', 'Black', 'white'],
		['Black AND white and red', 'Black', 'white and red'],
		['Sand', 'Sand', null],
		['Navy/cream', 'Navy', 'cream'],
		['', '', null]
	])('splits %j', (input, color, secondary) => {
		expect(splitColor(input)).toEqual({ color, colorSecondary: secondary });
	});
});

describe('status', () => {
	it.each([
		['Love', 'love'],
		['ok', 'ok'],
		['Okay', 'ok'],
		['OK, fine', 'ok'],
		['Rarely', 'rarely'],
		['rare', 'rarely'],
		['Rarely worn', 'rarely'],
		['DONATE', 'donate'],
		['', 'ok']
	])('maps %j', (input, expected) => {
		expect(parseStatus(input)).toBe(expected);
	});

	it('warns with the line number for an unknown value and uses ok', () => {
		const { rows, warnings } = parseWardrobeMarkdown(
			table('| Item | Status |', '| Tee | Favorite |')
		);
		expect(rows[0].status).toBe('ok');
		expect(warnings).toHaveLength(1);
		expect(warnings[0].line).toBe(5);
		expect(warnings[0].message).toContain('Favorite');
	});
});

describe('cell cleaning', () => {
	it('removes markdown marks', () => {
		expect(cleanCell('**Bold** and _italic_ and `code`')).toBe('Bold and italic and code');
		expect(cleanCell('[Shop page](https://example.com/a_b)')).toBe('Shop page');
		expect(cleanCell('one<br>two<br/>three')).toBe('one two three');
		expect(cleanCell('snake_case_word')).toBe('snake_case_word');
		expect(cleanCell('2 * 3')).toBe('2 * 3');
		expect(cleanCell('size 8\\.5 \\- wide')).toBe('size 8.5 - wide');
	});

	it('cleans cells inside a table row', () => {
		const { rows } = parseWardrobeMarkdown(
			table('| Item | Notes |', '| **Wrap** dress | see [link](http://x.y)<br>soft |')
		);
		expect(rows[0]).toMatchObject({ name: 'Wrap dress', notes: 'see link soft' });
	});

	it('reads an escaped pipe as a pipe inside the cell', () => {
		const { rows } = parseWardrobeMarkdown(table('| Item | Notes |', '| Tee \\| Tank | a \\| b |'));
		expect(rows[0]).toMatchObject({ name: 'Tee | Tank', notes: 'a | b' });
	});

	it('trims padded cells and non-breaking spaces', () => {
		const { rows } = parseWardrobeMarkdown(table('| Item |', '|    Tee    |'));
		expect(rows[0].name).toBe('Tee');
	});
});

describe('structure', () => {
	it('throws, with the line, for a table before the first heading', () => {
		const text = '| Item |\n| --- |\n| Tee |\n\n## Tops\n';
		expect(() => parseWardrobeMarkdown(text)).toThrow(ParseError);
		expect(() => parseWardrobeMarkdown(text)).toThrow(/Line 1/);
	});

	it('skips text between headings and tables', () => {
		const text = 'Intro text\n\n## Tops\n\nSome note.\n\n| Item |\n| --- |\n| Tee |\n\nAfter.\n';
		expect(parseWardrobeMarkdown(text).rows).toHaveLength(1);
	});

	it('warns for a row that has data but no Item', () => {
		const { rows, warnings } = parseWardrobeMarkdown(table('| Item | Color |', '| | Red |'));
		expect(rows).toEqual([]);
		expect(warnings).toHaveLength(1);
	});

	it('gives an empty result for an empty file', () => {
		expect(parseWardrobeMarkdown('')).toEqual({ rows: [], warnings: [] });
	});
});
